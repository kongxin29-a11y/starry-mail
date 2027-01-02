import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
import { HttpError, getJwtSecret } from '../env.ts';
import { ensureSeeded } from '../db/seed.ts';
import { hashPassword, hmacSha256Hex, sha256Hex, timingSafeEqual } from '../lib/crypto.ts';
import { disconnectRealtimeUser } from '../lib/realtime.ts';
import { loginUser, registerUser } from '../services/auth.ts';
import { sendSystemEmail } from '../services/send.ts';
import { getBootstrapConfig } from '../services/settings-repo.ts';
import {
  enforceRateLimit,
  enforceTurnstilePolicy,
  extractClientIp,
  recordVerifyAttemptIfRule
} from '../services/turnstile.ts';
import { buildSessionCookie, logAudit, parseJson, type AppDeps, type AppEnv } from './shared.ts';

function generateSixDigitCode(): string {
  const limit = 0x100000000 - (0x100000000 % 900000);
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) {
      return String(100000 + (buf[0] % 900000));
    }
  }
}

export function createAuthRoutes(deps?: AppDeps) {
  const app = new Hono<AppEnv>();

  app.get('/api/bootstrap', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    const config = await getBootstrapConfig(c.env, { hasR2Storage: Boolean(c.env.R2), clientIp: ip });
    return c.json({ ok: true, config });
  });

  app.post('/api/auth/login', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`login:${ip}`, 30, 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(
      c.req.raw,
      z.object({
        email: z.string().email().max(254),
        password: z.string().min(4).max(128),
        totpCode: z.string().max(12).optional(),
        turnstileToken: z.string().optional()
      })
    );
    await enforceRateLimit(`login_email:${body.email.trim().toLowerCase()}`, 15, 5 * 60_000, c.env.RATE_LIMIT_AUTH);
    await enforceTurnstilePolicy(c.env, 'login', body.turnstileToken, ip, deps?.turnstileFetcher);
    let data;
    try {
      data = await loginUser(c.env, body);
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : '账号或密码错误';
      await logAudit(
        c,
        { id: 0, email: body.email.trim().toLowerCase() },
        'login.failed',
        body.email.trim().toLowerCase(),
        `尝试登录 ${body.email.trim().toLowerCase()} 失败：${reason}`
      );
      throw err;
    }
    await logAudit(
      c,
      data.user,
      data.user.role === 'admin' ? 'admin.login' : 'user.login',
      data.user.email,
      data.user.role === 'admin' ? '管理员登录工作台' : '用户登录工作台'
    );
    c.header('Set-Cookie', buildSessionCookie(c.req.url, data.token, 7 * 86400, c.req.raw.headers));
    return c.json({ ok: true, ...data });
  });

  app.post('/api/auth/register', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`register:${ip}`, 20, 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(
      c.req.raw,
      z.object({
        localPart: z.string().min(1).max(64),
        domain: z.string().min(1).max(128),
        password: z.string().min(6).max(128),
        name: z.string().max(64).optional(),
        inviteCode: z.string().max(64).optional(),
        turnstileToken: z.string().optional()
      })
    );
    await enforceTurnstilePolicy(c.env, 'reg', body.turnstileToken, ip, deps?.turnstileFetcher);
    const data = await registerUser(c.env, body);
    await recordVerifyAttemptIfRule(c.env, 'reg', ip);
    await logAudit(
      c,
      data.user,
      'user.register',
      data.user.email,
      body.inviteCode ? `使用注册密钥 ${body.inviteCode.trim()} 注册账号` : '自主注册新账号'
    );
    c.header('Set-Cookie', buildSessionCookie(c.req.url, data.token, 7 * 86400, c.req.raw.headers));
    return c.json({ ok: true, ...data }, 201);
  });

  app.post('/api/auth/logout', (c) => {
    c.header('Set-Cookie', buildSessionCookie(c.req.url, '', 0, c.req.raw.headers));
    return c.json({ ok: true });
  });

  app.post('/api/auth/forgot-password', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`forgot_pwd:${ip}`, 10, 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(
      c.req.raw,
      z.object({
        email: z.string().email().max(254),
        turnstileToken: z.string().optional()
      })
    );
    await enforceRateLimit(`forgot_pwd_email:${body.email.trim().toLowerCase()}`, 5, 15 * 60_000, c.env.RATE_LIMIT_AUTH);
    await enforceTurnstilePolicy(c.env, 'login', body.turnstileToken, ip, deps?.turnstileFetcher);
    const userRow = await c.env.DB.prepare(
      'SELECT id, email, role, recovery_email FROM users WHERE LOWER(email) = LOWER(?) AND status = ?'
    )
      .bind(body.email.trim(), 'active')
      .first<{ id: number; email: string; role: string; recovery_email: string }>();

    if (userRow && userRow.role !== 'admin' && userRow.recovery_email?.trim()) {
      const boundRecoveryEmail = userRow.recovery_email.trim();
      const code = generateSixDigitCode();
      const tokenHash = await hmacSha256Hex(`reset:${userRow.id}:${code}`, getJwtSecret(c.env));
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      const dispatchTask = (async () => {
        // Only invalidate previous unused reset tokens AFTER system email send succeeds
        const sent = await sendSystemEmail(
          c.env,
          boundRecoveryEmail,
          `[${c.env.SITE_NAME || 'StarryMail'}] 密码重置验证码`,
          `您的账户 ${userRow.email} 正在申请重置密码。\n\n重置验证码：${code}\n\n有效期 15 分钟，如非本人操作请忽略。`,
          deps?.brevoFetcher
        ).catch(() => false);
        if (sent) {
          await c.env.DB.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL')
            .bind(now, userRow.id)
            .run();
          await c.env.DB.prepare(
            `INSERT INTO password_reset_tokens (user_id, token_hash, attempts, expires_at, created_at)
             SELECT id, ?, 0, ?, ? FROM users WHERE id = ? AND recovery_email = ? AND status = 'active'`
          )
            .bind(tokenHash, expiresAt, now, userRow.id, boundRecoveryEmail)
            .run();
        }
      })();
      let scheduledInBg = false;
      try {
        if (c.executionCtx && typeof c.executionCtx.waitUntil === 'function') {
          c.executionCtx.waitUntil(dispatchTask);
          scheduledInBg = true;
        }
      } catch {
        // executionCtx may be absent in unit tests
      }
      if (!scheduledInBg) {
        await dispatchTask;
      }
    }
    return c.json({ ok: true });
  });

  app.post('/api/auth/reset-password', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`reset_pwd:${ip}`, 15, 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(
      c.req.raw,
      z.object({
        email: z.string().email().max(254),
        code: z.string().min(6).max(32),
        newPassword: z.string().min(6).max(128)
      })
    );
    await enforceRateLimit(`reset_pwd_email:${body.email.trim().toLowerCase()}`, 10, 15 * 60_000, c.env.RATE_LIMIT_AUTH);
    const userRow = await c.env.DB.prepare(
      'SELECT id, email, role, status, recovery_code_hash FROM users WHERE LOWER(email) = LOWER(?)'
    )
      .bind(body.email.trim())
      .first<{ id: number; email: string; role: string; status: string; recovery_code_hash: string }>();
    if (!userRow || userRow.role === 'admin' || userRow.status !== 'active') {
      throw new HttpError(400, '恢复码或验证码无效', 'RESET_INVALID');
    }

    const secret = getJwtSecret(c.env);
    const now = new Date().toISOString();
    const submittedCode = body.code.trim();
    const tokenHash = await hmacSha256Hex(`reset:${userRow.id}:${submittedCode}`, secret);
    const activeToken = await c.env.DB.prepare(
      'SELECT id, token_hash, attempts FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1'
    )
      .bind(userRow.id, now)
      .first<{ id: number; token_hash: string; attempts: number }>();

    const enc = new TextEncoder();
    let matchedResetToken = false;
    let claimedAttempt = false;
    let attemptNumber = 0;

    if (activeToken) {
      // Atomically claim an attempt slot BEFORE comparing hashes so concurrent requests cannot exceed 5 guesses
      const bumpRes = await c.env.DB.prepare(
        'UPDATE password_reset_tokens SET attempts = COALESCE(attempts, 0) + 1 WHERE id = ? AND used_at IS NULL AND COALESCE(attempts, 0) < 5 AND expires_at > ?'
      )
        .bind(activeToken.id, now)
        .run();
      if (Number(bumpRes.meta.changes || 0) === 1) {
        claimedAttempt = true;
        attemptNumber = Number(activeToken.attempts || 0) + 1;
        matchedResetToken = timingSafeEqual(enc.encode(activeToken.token_hash), enc.encode(tokenHash));
      }
    }

    const upperCode = submittedCode.toUpperCase();
    const recHashHmac = await hmacSha256Hex(`recovery:${upperCode}`, secret);
    const recHashLegacy = await sha256Hex(upperCode);
    const usedRecoveryCode = Boolean(
      userRow.recovery_code_hash &&
        (timingSafeEqual(enc.encode(userRow.recovery_code_hash), enc.encode(recHashHmac)) ||
          timingSafeEqual(enc.encode(userRow.recovery_code_hash), enc.encode(recHashLegacy)))
    );

    if (!matchedResetToken && !usedRecoveryCode) {
      if (claimedAttempt && activeToken && attemptNumber >= 5) {
        await c.env.DB.prepare(
          'UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL AND COALESCE(attempts, 0) >= 5'
        )
          .bind(now, activeToken.id)
          .run();
      }
      throw new HttpError(400, '恢复码或验证码无效或已过期', 'RESET_INVALID');
    }

    const nextHash = await hashPassword(body.newPassword);
    if (matchedResetToken && activeToken) {
      const claim = await c.env.DB.prepare(
        'UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL AND expires_at > ?'
      )
        .bind(now, activeToken.id, now)
        .run();
      if (Number(claim.meta.changes || 0) !== 1) {
        throw new HttpError(400, '验证码已被使用或已过期', 'RESET_INVALID');
      }
      await c.env.DB.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
        .bind(nextHash, userRow.id)
        .run();
    } else {
      const claim = await c.env.DB.prepare(
        "UPDATE users SET password_hash = ?, token_version = token_version + 1, recovery_code_hash = '' WHERE id = ? AND recovery_code_hash = ?"
      )
        .bind(nextHash, userRow.id, userRow.recovery_code_hash)
        .run();
      if (Number(claim.meta.changes || 0) !== 1) {
        throw new HttpError(400, '恢复码已被使用或已失效', 'RESET_INVALID');
      }
      await c.env.DB.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL')
        .bind(now, userRow.id)
        .run();
    }

    await c.env.DB.prepare('UPDATE api_keys SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .bind(now, userRow.id)
      .run();
    await disconnectRealtimeUser(c.env, userRow.id);
    await logAudit(
      c,
      { id: userRow.id, email: userRow.email },
      'user.password_reset',
      userRow.email,
      matchedResetToken ? '通过邮箱验证码重置密码' : '通过恢复码重置密码'
    );
    return c.json({ ok: true });
  });

  return app;
}
