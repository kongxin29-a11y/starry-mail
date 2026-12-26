import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
import { HttpError } from '../env.ts';
import { generateTotpSecret, verifyTotpCode } from '../lib/totp.ts';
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
import { createApiKey, listApiKeys, revokeApiKey } from '../services/public-api.ts';
import { logAudit, parseJson, type AppEnv } from './shared.ts';

export function createMeRoutes() {
  const app = new Hono<AppEnv>();

  app.get('/api/me/profile', async (c) => {
    return c.json({ ok: true, user: c.get('user') });
  });

  app.patch('/api/me/profile', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        name: z.string().optional(),
        avatarUrl: z.string().optional(),
        signature: z.string().optional(),
        currentPassword: z.string().optional(),
        newPassword: z.string().min(6).optional()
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
    return c.json({ ok: true, ...result });
  });

  app.post('/api/me/logout-all', async (c) => {
    await invalidateAllSessions(c.env.DB, c.get('user').id);
    await logAudit(c, c.get('user'), 'user.logout_all', c.get('user').email, '强制下线所有设备会话');
    return c.json({ ok: true });
  });

  app.delete('/api/me/account', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        password: z.string().min(1)
      })
    );
    await deleteSelfAccount(c.env, c.get('user').id, body.password);
    await logAudit(c, c.get('user'), 'user.self_delete', c.get('user').email, '用户自主注销账号');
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
        name: z.string().default(''),
        matchField: z.enum(['from', 'subject', 'alias']),
        matchValue: z.string().min(1),
        action: z.enum(['mark_read', 'star', 'trash', 'spam'])
      })
    );
    const rule = await createMailRule(c.env.DB, c.get('user').id, body);
    return c.json({ ok: true, rule }, 201);
  });

  app.patch('/api/me/rules/:id', async (c) => {
    const body = await parseJson(c.req.raw, z.object({ enabled: z.boolean() }));
    await toggleMailRule(c.env.DB, c.get('user').id, Number(c.req.param('id')), body.enabled);
    return c.json({ ok: true });
  });

  app.delete('/api/me/rules/:id', async (c) => {
    await deleteMailRule(c.env.DB, c.get('user').id, Number(c.req.param('id')));
    return c.json({ ok: true });
  });

  app.get('/api/me/templates', async (c) => {
    const templates = await listReplyTemplates(c.env.DB, c.get('user').id);
    return c.json({ ok: true, templates });
  });

  app.post('/api/me/templates', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ title: z.string().min(1), content: z.string().min(1) })
    );
    const template = await createReplyTemplate(c.env.DB, c.get('user').id, body);
    return c.json({ ok: true, template }, 201);
  });

  app.delete('/api/me/templates/:id', async (c) => {
    await deleteReplyTemplate(c.env.DB, c.get('user').id, Number(c.req.param('id')));
    return c.json({ ok: true });
  });

  app.post('/api/me/recovery-code', async (c) => {
    const u = c.get('user');
    const rawBytes = crypto.getRandomValues(new Uint8Array(6));
    const hex = Array.from(rawBytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const recoveryCode = `SR-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
    const recDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(recoveryCode));
    const recoveryCodeHash = Array.from(new Uint8Array(recDigest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    await c.env.DB.prepare('UPDATE users SET recovery_code_hash = ? WHERE id = ?')
      .bind(recoveryCodeHash, u.id)
      .run();
    return c.json({ ok: true, recoveryCode });
  });

  app.post('/api/me/totp/setup', async (c) => {
    const u = c.get('user');
    const secret = generateTotpSecret();
    await c.env.DB.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 0 WHERE id = ?')
      .bind(secret, u.id)
      .run();
    const issuer = encodeURIComponent(c.env.SITE_NAME || 'StarryMail');
    const account = encodeURIComponent(u.email);
    const otpauthUrl = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}`;
    return c.json({ ok: true, secret, otpauthUrl });
  });

  app.post('/api/me/totp/enable', async (c) => {
    const u = c.get('user');
    const body = await parseJson(c.req.raw, z.object({ code: z.string().min(6).max(8) }));
    const row = await c.env.DB.prepare('SELECT totp_secret FROM users WHERE id = ?')
      .bind(u.id)
      .first<{ totp_secret: string }>();
    if (!row?.totp_secret) throw new HttpError(400, '请先初始化 TOTP 密钥', 'TOTP_NOT_SETUP');
    const valid = await verifyTotpCode(row.totp_secret, body.code);
    if (!valid) throw new HttpError(400, '验证码错误或已过期', 'TOTP_INVALID');
    await c.env.DB.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?').bind(u.id).run();
    return c.json({ ok: true, enabled: true });
  });

  app.post('/api/me/totp/disable', async (c) => {
    const u = c.get('user');
    await c.env.DB.prepare("UPDATE users SET totp_enabled = 0, totp_secret = '' WHERE id = ?").bind(u.id).run();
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
    const key = await createApiKey(c.env.DB, c.get('user').id, body);
    await logAudit(c, c.get('user'), 'api_key.create', key.keyPrefix, `创建 API Key「${key.name}」`);
    return c.json({ ok: true, key }, 201);
  });

  app.delete('/api/me/api-keys/:id', async (c) => {
    const id = c.req.param('id');
    await revokeApiKey(c.env.DB, c.get('user').id, id);
    await logAudit(c, c.get('user'), 'api_key.revoke', id, `吊销 API Key ${id}`);
    return c.json({ ok: true });
  });

  return app;
}
