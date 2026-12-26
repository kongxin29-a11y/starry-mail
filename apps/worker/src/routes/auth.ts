import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
import { HttpError } from '../env.ts';
import { ensureSeeded } from '../db/seed.ts';
import { loginUser, registerUser } from '../services/auth.ts';
import { getPublicConfig } from '../services/settings-repo.ts';
import {
  enforceRateLimit,
  enforceTurnstilePolicy,
  extractClientIp,
  recordVerifyAttemptIfRule
} from '../services/turnstile.ts';
import { buildSessionCookie, logAudit, parseJson, type AppDeps, type AppEnv } from './shared.ts';

export function createAuthRoutes(deps?: AppDeps) {
  const app = new Hono<AppEnv>();

  app.get('/api/bootstrap', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    const config = await getPublicConfig(c.env.DB, { hasR2Storage: Boolean(c.env.R2), clientIp: ip });
    return c.json({ ok: true, config });
  });

  app.post('/api/auth/login', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    enforceRateLimit(`login:${ip}`, 30, 60_000);
    const body = await parseJson(
      c.req.raw,
      z.object({
        email: z.string().email(),
        password: z.string().min(4),
        totpCode: z.string().optional(),
        turnstileToken: z.string().optional()
      })
    );
    await enforceTurnstilePolicy(c.env.DB, 'login', body.turnstileToken, ip, deps?.turnstileFetcher);
    let data;
    try {
      data = await loginUser(c.env, body);
    } catch (err: any) {
      await logAudit(
        c,
        { id: 0, email: body.email.trim().toLowerCase() },
        'login.failed',
        body.email.trim().toLowerCase(),
        `尝试登录 ${body.email.trim().toLowerCase()} 失败：${err?.message || '账号或密码错误'}`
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
    c.header('Set-Cookie', buildSessionCookie(c.req.url, data.token));
    return c.json({ ok: true, ...data });
  });

  app.post('/api/auth/register', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    enforceRateLimit(`register:${ip}`, 20, 60_000);
    const body = await parseJson(
      c.req.raw,
      z.object({
        localPart: z.string().min(1),
        domain: z.string().min(1),
        password: z.string().min(6),
        name: z.string().optional(),
        inviteCode: z.string().optional(),
        turnstileToken: z.string().optional()
      })
    );
    await enforceTurnstilePolicy(c.env.DB, 'reg', body.turnstileToken, ip, deps?.turnstileFetcher);
    const data = await registerUser(c.env, body);
    await recordVerifyAttemptIfRule(c.env.DB, 'reg', ip);
    await logAudit(
      c,
      data.user,
      'user.register',
      data.user.email,
      body.inviteCode ? `使用注册密钥 ${body.inviteCode.trim()} 注册账号` : '自主注册新账号'
    );
    c.header('Set-Cookie', buildSessionCookie(c.req.url, data.token));
    return c.json({ ok: true, ...data }, 201);
  });

  app.post('/api/auth/logout', (c) => {
    c.header('Set-Cookie', buildSessionCookie(c.req.url, '', 0));
    return c.json({ ok: true });
  });

  app.post('/api/auth/forgot-password', async (c) => {
    await ensureSeeded(c.env);
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || '127.0.0.1';
    enforceRateLimit(`forgot_pwd:${ip}`, 10, 60_000);
    const body = await parseJson(
      c.req.raw,
      z.object({
        email: z.string().email(),
        turnstileToken: z.string().optional()
      })
    );
    await enforceTurnstilePolicy(c.env.DB, 'login', body.turnstileToken, ip);
    const userRow = await c.env.DB.prepare(
      'SELECT id, email, recovery_email FROM users WHERE LOWER(email) = LOWER(?) AND status = ?'
    )
      .bind(body.email.trim(), 'active')
      .first<{ id: number; email: string; recovery_email: string }>();

    if (userRow && userRow.recovery_email?.trim()) {
      const code = String(Math.floor(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)));
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${userRow.id}:${code}`));
      const tokenHash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      await c.env.DB.prepare(
        'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
      )
        .bind(userRow.id, tokenHash, expiresAt, now)
        .run();

      const aliasRow = await c.env.DB.prepare('SELECT id FROM aliases WHERE user_id = ? ORDER BY is_primary DESC, id ASC LIMIT 1')
        .bind(userRow.id)
        .first<{ id: number }>();
      if (aliasRow) {
        const { sendOutboundEmail } = await import('../services/send.ts');
        await sendOutboundEmail(c.env, userRow.id, {
          fromAliasId: aliasRow.id,
          to: [{ address: userRow.recovery_email.trim() }],
          subject: `[${c.env.SITE_NAME || 'StarryMail'}] 密码重置验证码`,
          textBody: `您的账户 ${userRow.email} 正在申请重置密码。\n\n重置验证码：${code}\n\n有效期 15 分钟，如非本人操作请忽略。`
        }).catch(() => {});
      }
    }
    return c.json({ ok: true });
  });

  app.post('/api/auth/reset-password', async (c) => {
    await ensureSeeded(c.env);
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || '127.0.0.1';
    enforceRateLimit(`reset_pwd:${ip}`, 15, 60_000);
    const body = await parseJson(
      c.req.raw,
      z.object({
        email: z.string().email(),
        code: z.string().min(6).max(32),
        newPassword: z.string().min(6).max(128)
      })
    );
    const userRow = await c.env.DB.prepare('SELECT id, role, recovery_code_hash FROM users WHERE LOWER(email) = LOWER(?)')
      .bind(body.email.trim())
      .first<{ id: number; role: string; recovery_code_hash: string }>();
    if (!userRow) throw new HttpError(400, '恢复码或验证码无效', 'RESET_INVALID');
    if (userRow.role === 'admin') {
      throw new HttpError(403, '管理员账号禁止通过公开接口重置密码', 'ADMIN_RESET_FORBIDDEN');
    }

    const { hashPassword } = await import('../lib/crypto.ts');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${userRow.id}:${body.code.trim()}`));
    const tokenHash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    const now = new Date().toISOString();
    const tokenRow = await c.env.DB.prepare(
      'SELECT id FROM password_reset_tokens WHERE user_id = ? AND token_hash = ? AND used_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1'
    )
      .bind(userRow.id, tokenHash, now)
      .first<{ id: number }>();

    const recDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.code.trim().toUpperCase()));
    const recHash = Array.from(new Uint8Array(recDigest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    const usedRecoveryCode = Boolean(userRow.recovery_code_hash && userRow.recovery_code_hash === recHash);

    if (!tokenRow && !usedRecoveryCode) {
      throw new HttpError(400, '恢复码或验证码无效或已过期', 'RESET_INVALID');
    }

    const nextHash = await hashPassword(body.newPassword);
    if (tokenRow) {
      await c.env.DB.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').bind(now, tokenRow.id).run();
    }
    await c.env.DB.prepare(
      usedRecoveryCode
        ? "UPDATE users SET password_hash = ?, token_version = token_version + 1, recovery_code_hash = '' WHERE id = ?"
        : 'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?'
    )
      .bind(nextHash, userRow.id)
      .run();
    return c.json({ ok: true });
  });

  return app;
}
