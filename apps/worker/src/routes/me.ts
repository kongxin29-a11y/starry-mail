import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
import { getSettingsKekCandidates, HttpError, getJwtSecret } from '../env.ts';
import { decryptSettingValue, encryptSettingValue, hmacSha256Hex, timingSafeEqual, verifyPassword } from '../lib/crypto.ts';
import { disconnectRealtimeUser } from '../lib/realtime.ts';
import { generateTotpSecret, verifyTotpStep } from '../lib/totp.ts';
import { deleteSelfAccount, invalidateAllSessions, updateUserProfile } from '../services/auth.ts';
import {
  createMailRule,
  createReplyTemplate,
  deleteMailRule,
  deleteReplyTemplate,
  listMailRules,
  listReplyTemplates,
  toggleMailRule
} from '../services/extras.ts';
import { createApiKey, deleteApiKey, listApiKeys, revokeApiKey } from '../services/public-api.ts';
import { getConfiguredDomains } from '../services/settings-repo.ts';
import { enforceRateLimit } from '../services/turnstile.ts';
import { buildSessionCookie, logAudit, parseJson, type AppEnv } from './shared.ts';

async function sha256HexLegacy(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function createMeRoutes() {
  const app = new Hono<AppEnv>();

  app.get('/api/me/profile', async (c) => {
    return c.json({ ok: true, user: c.get('user') });
  });

  app.patch('/api/me/profile', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        name: z.string().max(64).optional(),
        avatarUrl: z.string().max(70000).optional(),
        signature: z.string().max(2000).optional(),
        currentPassword: z.string().max(128).optional(),
        newPassword: z.string().min(6).max(128).optional()
      })
    );
    const result = await updateUserProfile(c.env, c.get('user').id, body);
    const changes: string[] = [];
    if (body.name !== undefined) changes.push('昵称');
    if (body.avatarUrl !== undefined) changes.push('头像');
    if (body.signature !== undefined) changes.push('邮件签名');
    if (body.newPassword) changes.push('登录密码');
    if (changes.length > 0) {
      await logAudit(
        c,
        c.get('user'),
        body.newPassword ? 'user.password_change' : 'user.profile_update',
        c.get('user').email,
        `修改了${changes.join('、')}`
      );
    }
    if (result.token) {
      c.header('Set-Cookie', buildSessionCookie(c.req.url, result.token, 7 * 86400, c.req.raw.headers));
      await disconnectRealtimeUser(c.env, c.get('user').id);
    }
    return c.json({ ok: true, ...result });
  });

  app.patch('/api/me/recovery-email', async (c) => {
    const u = c.get('user');
    await enforceRateLimit(`recovery_email:${u.id}`, 10, 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(
      c.req.raw,
      z.object({
        recoveryEmail: z.string().max(254),
        currentPassword: z.string().min(1).max(128)
      })
    );
    const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
      .bind(u.id)
      .first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(body.currentPassword, row.password_hash))) {
      throw new HttpError(403, '当前密码校验失败', 'INVALID_PASSWORD');
    }
    if (u.role === 'admin') {
      throw new HttpError(400, '管理员账号不支持通过备用邮箱找回密码', 'ADMIN_RECOVERY_FORBIDDEN');
    }
    const cleanEmail = body.recoveryEmail.trim().toLowerCase();
    if (cleanEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new HttpError(400, '备用邮箱格式无效', 'INVALID_EMAIL');
      }
      const domain = cleanEmail.split('@')[1] || '';
      const localDomains = await getConfiguredDomains(c.env.DB);
      if (localDomains.includes(domain)) {
        throw new HttpError(400, '备用邮箱不可绑定本站域内地址', 'RECOVERY_EMAIL_LOCAL_DOMAIN');
      }
    }
    const nowIso = new Date().toISOString();
    await c.env.DB.prepare('UPDATE users SET recovery_email = ? WHERE id = ?').bind(cleanEmail, u.id).run();
    // Invalidate any pending password reset codes whenever recovery email changes or is cleared
    await c.env.DB.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL')
      .bind(nowIso, u.id)
      .run();
    await logAudit(c, u, 'user.recovery_email', cleanEmail || '(cleared)', cleanEmail ? '更新备用找回邮箱' : '解绑备用找回邮箱');
    return c.json({ ok: true, recoveryEmail: cleanEmail });
  });

  app.post('/api/me/logout-all', async (c) => {
    await invalidateAllSessions(c.env.DB, c.get('user').id);
    await disconnectRealtimeUser(c.env, c.get('user').id);
    await logAudit(c, c.get('user'), 'user.logout_all', c.get('user').email, '强制下线所有设备会话');
    c.header('Set-Cookie', buildSessionCookie(c.req.url, '', 0, c.req.raw.headers));
    return c.json({ ok: true });
  });

  app.delete('/api/me/account', async (c) => {
    await enforceRateLimit(`self_delete:${c.get('user').id}`, 5, 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(
      c.req.raw,
      z.object({
        password: z.string().min(1).max(128)
      })
    );
    await deleteSelfAccount(c.env, c.get('user').id, body.password);
    await logAudit(c, c.get('user'), 'user.self_delete', c.get('user').email, '用户自主注销账号');
    c.header('Set-Cookie', buildSessionCookie(c.req.url, '', 0, c.req.raw.headers));
    return c.json({ ok: true });
  });

  app.get('/api/me/rules', async (c) => {
    const rules = await listMailRules(c.env.DB, c.get('user').id);
    return c.json({ ok: true, rules });
  });

  app.post('/api/me/rules', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        name: z.string().max(64).default(''),
        matchField: z.enum(['from', 'subject', 'alias']),
        matchValue: z.string().min(1).max(200),
        action: z.enum(['mark_read', 'star', 'trash', 'spam'])
      })
    );
    const rule = await createMailRule(c.env.DB, c.get('user').id, body);
    return c.json({ ok: true, rule }, 201);
  });

  app.patch('/api/me/rules/:id', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '无效规则 ID', 'INVALID_ID');
    const body = await parseJson(c.req.raw, z.object({ enabled: z.boolean() }));
    await toggleMailRule(c.env.DB, c.get('user').id, id, body.enabled);
    return c.json({ ok: true });
  });

  app.delete('/api/me/rules/:id', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '无效规则 ID', 'INVALID_ID');
    await deleteMailRule(c.env.DB, c.get('user').id, id);
    return c.json({ ok: true });
  });

  app.get('/api/me/templates', async (c) => {
    const templates = await listReplyTemplates(c.env.DB, c.get('user').id);
    return c.json({ ok: true, templates });
  });

  app.post('/api/me/templates', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ title: z.string().min(1).max(64), content: z.string().min(1).max(10000) })
    );
    const template = await createReplyTemplate(c.env.DB, c.get('user').id, body);
    return c.json({ ok: true, template }, 201);
  });

  app.delete('/api/me/templates/:id', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '无效模板 ID', 'INVALID_ID');
    await deleteReplyTemplate(c.env.DB, c.get('user').id, id);
    return c.json({ ok: true });
  });

  app.post('/api/me/recovery-code', async (c) => {
    const u = c.get('user');
    await enforceRateLimit(`recovery_code:${u.id}`, 5, 5 * 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(
      c.req.raw,
      z.object({
        password: z.string().min(1).max(128)
      })
    );
    const pwRow = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
      .bind(u.id)
      .first<{ password_hash: string }>();
    if (!pwRow || !(await verifyPassword(body.password, pwRow.password_hash))) {
      throw new HttpError(403, '当前密码校验失败', 'INVALID_PASSWORD');
    }
    const rawBytes = crypto.getRandomValues(new Uint8Array(8));
    const hex = Array.from(rawBytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const recoveryCode = `SR-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
    const recoveryCodeHash = await hmacSha256Hex(`recovery:${recoveryCode}`, getJwtSecret(c.env));
    await c.env.DB.prepare('UPDATE users SET recovery_code_hash = ? WHERE id = ?')
      .bind(recoveryCodeHash, u.id)
      .run();
    await logAudit(c, u, 'user.recovery_code', u.email, '重新生成账户恢复码');
    return c.json({ ok: true, recoveryCode });
  });

  app.post('/api/me/totp/setup', async (c) => {
    const u = c.get('user');
    await enforceRateLimit(`totp_setup:${u.id}`, 10, 5 * 60_000, c.env.RATE_LIMIT_AUTH);
    const existing = await c.env.DB.prepare('SELECT totp_enabled FROM users WHERE id = ?')
      .bind(u.id)
      .first<{ totp_enabled: number }>();
    if (existing && Number(existing.totp_enabled) === 1) {
      throw new HttpError(409, '两步验证已开启，请先验证并关闭当前两步验证后再重新绑定', 'TOTP_ALREADY_ENABLED');
    }
    const rawSecret = generateTotpSecret();
    const kek = getSettingsKekCandidates(c.env)[0] || '';
    const storedSecret = kek ? await encryptSettingValue(rawSecret, kek, `totp:${u.id}`) : rawSecret;
    const setupRes = await c.env.DB.prepare(
      'UPDATE users SET totp_secret = ?, totp_last_step = 0 WHERE id = ? AND totp_enabled = 0'
    )
      .bind(storedSecret, u.id)
      .run();
    if (Number(setupRes.meta.changes || 0) !== 1) {
      throw new HttpError(409, '两步验证已开启，请先验证并关闭当前两步验证后再重新绑定', 'TOTP_ALREADY_ENABLED');
    }
    const siteNameRow = await c.env.DB.prepare("SELECT value FROM system_settings WHERE key = 'site_name' LIMIT 1")
      .first<{ value: string }>()
      .catch(() => null);
    const issuer = encodeURIComponent((siteNameRow?.value || c.env.SITE_NAME || 'StarryMail').trim() || 'StarryMail');
    const account = encodeURIComponent(u.email);
    const otpauthUrl = `otpauth://totp/${issuer}:${account}?secret=${rawSecret}&issuer=${issuer}`;
    return c.json({ ok: true, secret: rawSecret, otpauthUrl });
  });

  app.post('/api/me/totp/cancel', async (c) => {
    const u = c.get('user');
    await c.env.DB.prepare("UPDATE users SET totp_secret = '' WHERE id = ? AND totp_enabled = 0")
      .bind(u.id)
      .run();
    return c.json({ ok: true });
  });

  app.post('/api/me/totp/enable', async (c) => {
    const u = c.get('user');
    await enforceRateLimit(`totp_enable:${u.id}`, 10, 5 * 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(c.req.raw, z.object({ code: z.string().min(6).max(8) }));
    const row = await c.env.DB.prepare('SELECT totp_secret, totp_enabled, totp_last_step FROM users WHERE id = ?')
      .bind(u.id)
      .first<{ totp_secret: string; totp_enabled: number; totp_last_step?: number }>();
    const plainTotpSecret = row?.totp_secret
      ? await decryptSettingValue(row.totp_secret, getSettingsKekCandidates(c.env), `totp:${u.id}`)
      : '';
    if (!row?.totp_secret || !plainTotpSecret) throw new HttpError(400, '请先初始化 TOTP 密钥', 'TOTP_NOT_SETUP');
    const { valid, step } = await verifyTotpStep(plainTotpSecret, body.code);
    if (!valid || step === null) throw new HttpError(400, '验证码错误或已过期', 'TOTP_INVALID');
    const res = await c.env.DB.prepare(
      'UPDATE users SET totp_enabled = 1, totp_last_step = ? WHERE id = ? AND totp_enabled = 0 AND totp_secret = ? AND COALESCE(totp_last_step, 0) < ?'
    )
      .bind(step, u.id, row.totp_secret, step)
      .run();
    if (Number(res.meta.changes || 0) !== 1) {
      throw new HttpError(400, '该动态码已被使用，请等待下一个周期', 'TOTP_REPLAYED');
    }
    await logAudit(c, u, 'user.totp_enable', u.email, '开启两步验证 (TOTP)');
    return c.json({ ok: true, enabled: true });
  });

  app.post('/api/me/totp/disable', async (c) => {
    const u = c.get('user');
    await enforceRateLimit(`totp_disable:${u.id}`, 10, 5 * 60_000, c.env.RATE_LIMIT_AUTH);
    const rawParsed = await c.req.json().catch(() => null);
    const raw = (rawParsed && typeof rawParsed === 'object' ? rawParsed : {}) as {
      code?: string;
      password?: string;
      recoveryCode?: string;
    };
    const row = await c.env.DB.prepare(
      'SELECT password_hash, totp_secret, totp_enabled, totp_last_step, recovery_code_hash FROM users WHERE id = ?'
    )
      .bind(u.id)
      .first<{
        password_hash: string;
        totp_secret: string;
        totp_enabled: number;
        totp_last_step?: number;
        recovery_code_hash?: string;
      }>();
    let consumedRecoveryCode = false;
    if (row && Number(row.totp_enabled) === 1) {
      let authorized = false;
      const plainTotpSecret = row.totp_secret
        ? await decryptSettingValue(row.totp_secret, getSettingsKekCandidates(c.env), `totp:${u.id}`)
        : '';
      if (raw.code && plainTotpSecret) {
        const { valid, step } = await verifyTotpStep(plainTotpSecret, String(raw.code).slice(0, 12));
        if (valid && step !== null && step > Number(row.totp_last_step || 0)) {
          authorized = true;
        }
      }
      if (!authorized && raw.recoveryCode && row.recovery_code_hash) {
        const upper = String(raw.recoveryCode).trim().toUpperCase().slice(0, 32);
        const hmac = await hmacSha256Hex(`recovery:${upper}`, getJwtSecret(c.env));
        const legacy = await sha256HexLegacy(upper);
        const enc = new TextEncoder();
        if (
          timingSafeEqual(enc.encode(row.recovery_code_hash), enc.encode(hmac)) ||
          timingSafeEqual(enc.encode(row.recovery_code_hash), enc.encode(legacy))
        ) {
          authorized = true;
          consumedRecoveryCode = true;
        }
      }
      if (!authorized && raw.password && row.password_hash) {
        authorized = await verifyPassword(String(raw.password).slice(0, 128), row.password_hash);
      }
      if (!authorized) {
        throw new HttpError(403, '关闭两步验证需要提供当前密码、动态验证码或恢复码', 'TOTP_DISABLE_VERIFY_REQUIRED');
      }
    }
    if (consumedRecoveryCode && row?.recovery_code_hash) {
      const claim = await c.env.DB.prepare(
        "UPDATE users SET totp_enabled = 0, totp_secret = '', totp_last_step = 0, recovery_code_hash = '' WHERE id = ? AND recovery_code_hash = ?"
      )
        .bind(u.id, row.recovery_code_hash)
        .run();
      if (Number(claim.meta.changes || 0) !== 1) {
        throw new HttpError(403, '恢复码已被使用或已失效', 'TOTP_DISABLE_VERIFY_REQUIRED');
      }
    } else {
      await c.env.DB.prepare("UPDATE users SET totp_enabled = 0, totp_secret = '', totp_last_step = 0 WHERE id = ?")
        .bind(u.id)
        .run();
    }
    await logAudit(c, u, 'user.totp_disable', u.email, '关闭两步验证 (TOTP)');
    return c.json({ ok: true, enabled: false });
  });

  app.get('/api/me/api-keys', async (c) => {
    const keys = await listApiKeys(c.env.DB, c.get('user').id);
    return c.json({ ok: true, keys });
  });

  app.post('/api/me/api-keys', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        name: z.string().min(1).max(64),
        scopes: z.array(z.enum(['email:read', 'otp:read', 'user:write'])).min(1),
        expiresInDays: z.number().int().min(1).max(3650).optional()
      })
    );
    const user = c.get('user');
    if (body.scopes.includes('user:write') && user.role !== 'admin') {
      throw new HttpError(403, '仅管理员可创建具备 user:write 权限的 API Key', 'FORBIDDEN');
    }
    const key = await createApiKey(c.env.DB, user.id, body);
    await logAudit(c, c.get('user'), 'api_key.create', key.keyPrefix, `创建 API Key「${key.name}」`);
    return c.json({ ok: true, key }, 201);
  });

  app.delete('/api/me/api-keys/:id', async (c) => {
    const id = c.req.param('id');
    await revokeApiKey(c.env.DB, c.get('user').id, id);
    await logAudit(c, c.get('user'), 'api_key.revoke', id, `吊销 API Key ${id}`);
    return c.json({ ok: true });
  });

  app.delete('/api/me/api-keys/:id/permanent', async (c) => {
    const id = c.req.param('id');
    await deleteApiKey(c.env.DB, c.get('user').id, id);
    await logAudit(c, c.get('user'), 'api_key.delete', id, `彻底删除 API Key ${id}`);
    return c.json({ ok: true });
  });

  return app;
}
