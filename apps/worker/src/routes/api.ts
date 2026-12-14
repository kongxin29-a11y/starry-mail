import { Hono } from 'hono';
import { z } from '@relay-mail/shared';
import { HttpError, getJwtSecret, type Env } from '../env.ts';
import { ensureSeeded } from '../db/seed.ts';
import { verifyJwt } from '../lib/crypto.ts';
import {
  deleteSelfAccount,
  invalidateAllSessions,
  loginUser,
  registerUser,
  updateUserProfile,
  verifySessionUser
} from '../services/auth.ts';
import { deleteUserAlias, listUserAliases, mintAlias, updateUserAlias } from '../services/alias.ts';
import { getEmailAttachmentBinary } from '../services/attachments.ts';
import {
  buildEmlExport,
  cleanupAdminEmails,
  emptyTrash,
  getEmailDetailWithThread,
  ingestInboundEmail,
  listEmails,
  permanentDeleteEmails,
  restoreEmails,
  setEmailStar,
  setEmailsRead,
  setEmailsSpam,
  softDeleteEmails
} from '../services/message.ts';
import { saveDraftEmail, sendOutboundEmail } from '../services/send.ts';
import { getPublicConfig } from '../services/settings-repo.ts';
import { translateEmailById } from '../services/translate.ts';
import {
  enforceRateLimit,
  enforceTurnstilePolicy,
  extractClientIp,
  recordVerifyAttemptIfRule
} from '../services/turnstile.ts';
import { processBrevoWebhook } from '../services/webhook.ts';
import { createPublicUser, generatePublicApiToken, queryPublicEmailList } from '../services/public-api.ts';
import {
  createRoleGroup,
  deleteRoleGroup,
  listRoleGroups,
  setDefaultRoleGroup,
  updateRoleGroup
} from '../services/rbac.ts';
import {
  batchDeleteAdminUsers,
  cleanupUnusedInviteCodes,
  createAdminUser,
  createInviteCode,
  deleteAdminUser,
  deleteInviteCode,
  deleteUserAliasForAdmin,
  diagnoseBrevoKeys,
  getAdminAnalytics,
  listAdminEmailDirectory,
  listInviteCodes,
  listInviteUsages,
  listUserAliasesForAdmin,
  listUsers,
  resetUserSendQuota,
  sendBrevoDiagnosticTest,
  setUserStatusOrRole,
  updateSystemConfig
} from '../services/admin.ts';

type Variables = {
  user: {
    id: number;
    email: string;
    name: string;
    role: 'admin' | 'member';
  };
};

async function parseJson<S extends z.ZodTypeAny>(request: Request, schema: S): Promise<z.output<S>> {
  const raw = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message || '请求参数格式有误', 'VALIDATION_ERROR');
  }
  return parsed.data;
}

export function createApp(deps?: {
  brevoFetcher?: typeof fetch;
  translateFetcher?: typeof fetch;
  turnstileFetcher?: typeof fetch;
  notificationFetcher?: typeof fetch;
}) {
  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json({ ok: false, code: error.code, message: error.message }, error.status as any);
    }
    console.error('Unhandled worker error:', error);
    return c.json({ ok: false, code: 'INTERNAL_ERROR', message: '服务器内部错误' }, 500);
  });

  // Public bootstrap & auth endpoints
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
        turnstileToken: z.string().optional()
      })
    );
    await enforceTurnstilePolicy(c.env.DB, 'login', body.turnstileToken, ip, deps?.turnstileFetcher);
    const data = await loginUser(c.env, body);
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
    return c.json({ ok: true, ...data }, 201);
  });

  // Public Open API (for external scripts / automation)
  app.post('/api/public/genToken', async (c) => {
    await ensureSeeded(c.env);
    const body = await parseJson(c.req.raw, z.object({ email: z.string().email(), password: z.string().min(4) }));
    const data = await generatePublicApiToken(c.env, body);
    return c.json({ ok: true, ...data });
  });

  app.post('/api/public/emailList', async (c) => {
    await ensureSeeded(c.env);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().min(10),
        toAddress: z.string().optional(),
        fromAddress: z.string().optional(),
        subject: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional()
      })
    );
    const items = await queryPublicEmailList(c.env, body);
    return c.json({ ok: true, items });
  });

  app.post('/api/public/addUser', async (c) => {
    await ensureSeeded(c.env);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().min(10),
        localPart: z.string().min(1),
        domain: z.string().min(1),
        password: z.string().min(6),
        name: z.string().optional()
      })
    );
    const user = await createPublicUser(c.env, body);
    return c.json({ ok: true, user }, 201);
  });

  // External image privacy proxy
  app.get('/api/proxy/image', async (c) => {
    const rawUrl = c.req.query('url') || '';
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return c.text('Invalid URL', 400);
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return c.text('Unsupported protocol', 400);
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host.startsWith('10.') || host.startsWith('192.168.')) {
      return c.text('Blocked host', 403);
    }
    const upstream = await fetch(parsed.toString(), { headers: { 'user-agent': 'RelayMail-Image-Proxy' } });
    if (!upstream.ok) return c.text('Upstream error', 502);
    const ct = upstream.headers.get('content-type') || 'application/octet-stream';
    if (!ct.startsWith('image/')) return c.text('Not an image', 400);
    return new Response(upstream.body, {
      status: 200,
      headers: { 'content-type': ct, 'cache-control': 'public, max-age=3600' }
    });
  });

  // Brevo Webhook endpoint (public, protected by optional BREVO_WEBHOOK_SECRET)
  app.post('/api/webhooks/brevo', async (c) => {
    await ensureSeeded(c.env);
    const payload = await c.req.json().catch(() => null);
    const secret = c.req.header('x-relay-webhook-secret') || c.req.query('secret');
    const result = await processBrevoWebhook(c.env, payload, secret);
    return c.json({ ok: true, ...result });
  });

  // Auth middleware for user routes
  app.use('/api/me/*', async (c, next) => {
    await ensureSeeded(c.env);
    const authHeader = c.req.header('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const claims = token ? await verifyJwt(token, getJwtSecret(c.env)) : null;
    if (!claims) {
      throw new HttpError(401, '未登录或会话已过期', 'UNAUTHORIZED');
    }
    const user = await verifySessionUser(c.env.DB, claims.sub, claims.tv);
    c.set('user', user);
    await next();
  });

  app.use('/api/aliases*', async (c, next) => {
    await ensureSeeded(c.env);
    const authHeader = c.req.header('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const claims = token ? await verifyJwt(token, getJwtSecret(c.env)) : null;
    if (!claims) throw new HttpError(401, '未登录或会话已过期', 'UNAUTHORIZED');
    const user = await verifySessionUser(c.env.DB, claims.sub, claims.tv);
    c.set('user', user);
    await next();
  });

  app.use('/api/emails*', async (c, next) => {
    await ensureSeeded(c.env);
    const authHeader = c.req.header('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const claims = token ? await verifyJwt(token, getJwtSecret(c.env)) : null;
    if (!claims) throw new HttpError(401, '未登录或会话已过期', 'UNAUTHORIZED');
    const user = await verifySessionUser(c.env.DB, claims.sub, claims.tv);
    c.set('user', user);
    await next();
  });

  app.use('/api/admin/*', async (c, next) => {
    await ensureSeeded(c.env);
    const authHeader = c.req.header('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const claims = token ? await verifyJwt(token, getJwtSecret(c.env)) : null;
    if (!claims) throw new HttpError(401, '未登录或会话已过期', 'UNAUTHORIZED');
    const user = await verifySessionUser(c.env.DB, claims.sub, claims.tv);
    if (user.role !== 'admin') throw new HttpError(403, '需要管理员权限', 'FORBIDDEN');
    c.set('user', user);
    await next();
  });

  // Profile
  app.get('/api/me/profile', async (c) => {
    return c.json({ ok: true, user: c.get('user') });
  });

  app.patch('/api/me/profile', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        name: z.string().optional(),
        currentPassword: z.string().optional(),
        newPassword: z.string().min(6).optional()
      })
    );
    const result = await updateUserProfile(c.env, c.get('user').id, body);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/me/logout-all', async (c) => {
    await invalidateAllSessions(c.env.DB, c.get('user').id);
    return c.json({ ok: true });
  });

  app.delete('/api/me/account', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        password: z.string().min(1)
      })
    );
    await deleteSelfAccount(c.env.DB, c.get('user').id, body.password);
    return c.json({ ok: true });
  });

  // Identity Aliases (unlimited creation, pause/resume, pin, label, delete)
  app.get('/api/aliases', async (c) => {
    const aliases = await listUserAliases(c.env.DB, c.get('user').id);
    return c.json({ ok: true, aliases });
  });

  app.post('/api/aliases', async (c) => {
    const ip = extractClientIp(c.req.raw.headers);
    const body = await parseJson(
      c.req.raw,
      z.object({
        localPart: z.string().optional(),
        domain: z.string().optional(),
        label: z.string().optional(),
        turnstileToken: z.string().optional()
      })
    );
    await enforceTurnstilePolicy(c.env.DB, 'add', body.turnstileToken, ip, deps?.turnstileFetcher);
    const alias = await mintAlias(c.env.DB, c.get('user').id, body);
    await recordVerifyAttemptIfRule(c.env.DB, 'add', ip);
    return c.json({ ok: true, alias }, 201);
  });

  app.patch('/api/aliases/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const body = await parseJson(
      c.req.raw,
      z.object({
        label: z.string().optional(),
        status: z.enum(['active', 'muted']).optional(),
        pinned: z.boolean().optional()
      })
    );
    const alias = await updateUserAlias(c.env.DB, c.get('user').id, id, body);
    return c.json({ ok: true, alias });
  });

  app.delete('/api/aliases/:id', async (c) => {
    const id = Number(c.req.param('id'));
    await deleteUserAlias(c.env.DB, c.get('user').id, id);
    return c.json({ ok: true });
  });

  // Emails & Threading & Trash Lifecycle
  app.get('/api/emails', async (c) => {
    const folder = (c.req.query('folder') || 'unified') as any;
    const aliasIdRaw = c.req.query('aliasId');
    const ownerUserIdRaw = c.req.query('ownerUserId');
    const allTypeRaw = c.req.query('allType');
    const memberOnly = c.req.query('memberOnly') === 'true';
    const customAliasOnly = c.req.query('customAliasOnly') === 'true';
    const sortRaw = c.req.query('sort');
    const q = c.req.query('q') || '';
    const limit = Number(c.req.query('limit') || 50);
    const offset = Number(c.req.query('offset') || 0);
    const user = c.get('user');

    const data = await listEmails(c.env.DB, user.id, user.role, {
      folder,
      aliasId: aliasIdRaw ? Number(aliasIdRaw) : undefined,
      ownerUserId: ownerUserIdRaw ? Number(ownerUserIdRaw) : undefined,
      allType:
        allTypeRaw === 'inbound' ||
        allTypeRaw === 'outbound' ||
        allTypeRaw === 'trash' ||
        allTypeRaw === 'noone'
          ? allTypeRaw
          : 'all',
      memberOnly,
      customAliasOnly,
      sort: sortRaw === 'asc' ? 'asc' : 'desc',
      q,
      limit,
      offset
    });
    return c.json({ ok: true, ...data });
  });

  app.get('/api/emails/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const user = c.get('user');
    const data = await getEmailDetailWithThread(c.env.DB, user.id, user.role, id);
    return c.json({ ok: true, ...data });
  });

  app.get('/api/emails/:id/export', async (c) => {
    const id = Number(c.req.param('id'));
    const user = c.get('user');
    const eml = await buildEmlExport(c.env.DB, user.id, user.role, id);
    return new Response(eml.content, {
      headers: {
        'content-type': 'message/rfc822; charset=utf-8',
        'content-disposition': `attachment; filename="${encodeURIComponent(eml.filename)}"`
      }
    });
  });

  app.get('/api/emails/:id/attachments/:attId', async (c) => {
    const emailId = Number(c.req.param('id'));
    const attId = c.req.param('attId');
    const download = c.req.query('download') === '1';
    const user = c.get('user');
    const att = await getEmailAttachmentBinary(c.env, emailId, attId, user.id, user.role);
    const safeName = encodeURIComponent(att.filename);
    const disposition = download ? `attachment; filename="${safeName}"` : `inline; filename="${safeName}"`;
    return new Response(att.bytes, {
      headers: {
        'content-type': att.mimeType || 'application/octet-stream',
        'content-disposition': disposition
      }
    });
  });

  app.post('/api/emails/:id/translate', async (c) => {
    const id = Number(c.req.param('id'));
    const raw = await c.req.json().catch(() => ({}));
    const force = Boolean((raw as any)?.force);
    const targetLang = typeof (raw as any)?.targetLang === 'string' ? (raw as any).targetLang : undefined;
    const user = c.get('user');
    const result = await translateEmailById(c.env.DB, user.id, user.role, id, {
      force,
      targetLang,
      fetcher: deps?.translateFetcher
    });
    return c.json({ ok: true, ...result });
  });

  app.post('/api/emails/send', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        fromAliasId: z.number().int().positive(),
        to: z.array(z.object({ address: z.string().email(), name: z.string().optional() })).min(1),
        cc: z.array(z.object({ address: z.string().email(), name: z.string().optional() })).optional(),
        bcc: z.array(z.object({ address: z.string().email(), name: z.string().optional() })).optional(),
        subject: z.string().default(''),
        htmlBody: z.string().optional(),
        textBody: z.string().optional(),
        attachments: z.array(z.object({ name: z.string(), content: z.string() })).optional(),
        mode: z.enum(['shared', 'individual']).optional(),
        draftId: z.number().int().optional(),
        inReplyTo: z.string().optional(),
        referencesHeader: z.string().optional()
      })
    );
    const result = await sendOutboundEmail(c.env, c.get('user').id, body, deps?.brevoFetcher);
    return c.json({ ok: true, ...result }, 201);
  });

  app.post('/api/emails/drafts', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        draftId: z.number().int().optional(),
        fromAliasId: z.number().int().positive(),
        to: z.array(z.object({ address: z.string(), name: z.string().optional() })).default([]),
        cc: z.array(z.object({ address: z.string(), name: z.string().optional() })).optional(),
        bcc: z.array(z.object({ address: z.string(), name: z.string().optional() })).optional(),
        subject: z.string().default(''),
        htmlBody: z.string().optional(),
        textBody: z.string().optional()
      })
    );
    const draft = await saveDraftEmail(c.env.DB, c.get('user').id, body);
    return c.json({ ok: true, draft });
  });

  app.post('/api/emails/read', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()), isRead: z.boolean() })
    );
    await setEmailsRead(c.env.DB, c.get('user').id, body.ids, body.isRead);
    return c.json({ ok: true });
  });

  app.post('/api/emails/spam', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1), isSpam: z.boolean() })
    );
    const result = await setEmailsSpam(c.env.DB, c.get('user').id, body.ids, body.isSpam);
    return c.json({ ok: true, ...result });
  });

  app.patch('/api/emails/:id/star', async (c) => {
    const id = Number(c.req.param('id'));
    const body = await parseJson(c.req.raw, z.object({ isStarred: z.boolean() }));
    await setEmailStar(c.env.DB, c.get('user').id, id, body.isStarred);
    return c.json({ ok: true });
  });

  app.post('/api/emails/trash', async (c) => {
    const body = await parseJson(c.req.raw, z.object({ ids: z.array(z.number().int().positive()) }));
    const user = c.get('user');
    const result = await softDeleteEmails(c.env.DB, user.id, user.role, body.ids);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/emails/restore', async (c) => {
    const body = await parseJson(c.req.raw, z.object({ ids: z.array(z.number().int().positive()) }));
    const user = c.get('user');
    const result = await restoreEmails(c.env.DB, user.id, user.role, body.ids);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/emails/permanent-delete', async (c) => {
    const body = await parseJson(c.req.raw, z.object({ ids: z.array(z.number().int().positive()) }));
    const user = c.get('user');
    const result = await permanentDeleteEmails(c.env, user.id, user.role, body.ids);
    return c.json({ ok: true, ...result });
  });

  app.delete('/api/emails/trash/empty', async (c) => {
    const result = await emptyTrash(c.env, c.get('user').id);
    return c.json({ ok: true, ...result });
  });

  // Admin Console
  app.get('/api/admin/config', async (c) => {
    const ip = extractClientIp(c.req.raw.headers);
    const config = await getPublicConfig(c.env.DB, { hasR2Storage: Boolean(c.env.R2), clientIp: ip });
    return c.json({ ok: true, config });
  });

  app.put('/api/admin/config', async (c) => {
    const ip = extractClientIp(c.req.raw.headers);
    const body = await parseJson(
      c.req.raw,
      z.object({
        siteName: z.string().optional(),
        allowRegister: z.boolean().optional(),
        requireInviteCode: z.boolean().optional(),
        allowMintAlias: z.boolean().optional(),
        reservedPrefixes: z.array(z.string()).optional(),
        otpAutoExtract: z.boolean().optional(),
        autoTranslate: z.boolean().optional(),
        defaultTheme: z.enum(['light', 'dark']).optional(),
        noticeEnabled: z.boolean().optional(),
  noticeSpeed: z.number().min(4).max(60).optional(),
        noticeTitle: z.string().optional(),
        noticeContent: z.string().optional(),
        domains: z.array(z.string()).optional(),
        brevoApiKeys: z.array(z.string()).optional(),
        trashRetentionDays: z.number().int().min(1).max(365).optional(),
        allowCatchAll: z.boolean().optional(),
        internalDirectSend: z.boolean().optional(),
        minEmailPrefix: z.number().int().min(1).max(32).optional(),
        globalBanSenders: z.array(z.string()).optional(),
        receiveEnabled: z.boolean().optional(),
        sendEnabled: z.boolean().optional(),
        registerVerify: z.enum(['open', 'close', 'rule']).optional(),
        loginVerify: z.enum(['open', 'close', 'rule']).optional(),
        addVerify: z.enum(['open', 'close', 'rule']).optional(),
        registerVerifyCount: z.number().int().min(1).max(100).optional(),
        loginVerifyCount: z.number().int().min(1).max(100).optional(),
        addVerifyCount: z.number().int().min(1).max(100).optional(),
        turnstileEnabled: z.boolean().optional(),
        turnstileSiteKey: z.string().optional(),
        turnstileSecretKey: z.string().optional(),
        tgBotEnabled: z.boolean().optional(),
        tgBotToken: z.string().optional(),
        tgChatId: z.string().optional(),
        forwardEnabled: z.boolean().optional(),
        forwardEmails: z.array(z.string()).optional(),
        forwardRuleMode: z.enum(['all', 'rule']).optional(),
        forwardRuleEmails: z.array(z.string()).optional(),
        customWebhookEnabled: z.boolean().optional(),
        customWebhookUrl: z.string().optional(),
        customWebhookSecret: z.string().optional()
      })
    );
    const config = await updateSystemConfig(c.env.DB, body, {
      hasR2Storage: Boolean(c.env.R2),
      clientIp: ip
    });
    return c.json({ ok: true, config });
  });

  const roleSchema = z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    permissions: z
      .array(
        z.enum([
          'alias:mint',
          'alias:delete',
          'email:send',
          'email:trash_restore',
          'email:permanent_delete',
          'email:translate',
          'user:delete',
          'admin:console'
        ])
      )
      .optional(),
    maxAliases: z.number().int().min(0).max(99999).optional(),
    sendMode: z.enum(['unlimited', 'count', 'day', 'internal', 'ban']).optional(),
    sendLimit: z.number().int().min(0).max(99999).optional(),
    availDomains: z.array(z.string()).optional(),
    banPatterns: z.array(z.string()).optional(),
    sortOrder: z.number().int().min(0).max(9999).optional()
  });

  app.get('/api/admin/roles', async (c) => {
    const roles = await listRoleGroups(c.env.DB);
    return c.json({ ok: true, roles });
  });

  app.post('/api/admin/roles', async (c) => {
    const body = await parseJson(c.req.raw, roleSchema);
    const role = await createRoleGroup(c.env.DB, body);
    return c.json({ ok: true, role }, 201);
  });

  app.put('/api/admin/roles/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const body = await parseJson(c.req.raw, roleSchema.partial());
    const role = await updateRoleGroup(c.env.DB, id, body);
    return c.json({ ok: true, role });
  });

  app.patch('/api/admin/roles/:id/default', async (c) => {
    const id = Number(c.req.param('id'));
    await setDefaultRoleGroup(c.env.DB, id);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/roles/:id', async (c) => {
    const id = Number(c.req.param('id'));
    await deleteRoleGroup(c.env.DB, id);
    return c.json({ ok: true });
  });

  app.get('/api/admin/users', async (c) => {
    const sort = c.req.query('sort') === 'asc' ? 'asc' : 'desc';
    const users = await listUsers(c.env.DB, sort);
    return c.json({ ok: true, users });
  });

  app.post('/api/admin/users', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        localPart: z.string().min(1),
        domain: z.string().optional(),
        password: z.string().min(6),
        name: z.string().optional(),
        roleId: z.number().int().positive().optional(),
        role: z.enum(['admin', 'member']).optional()
      })
    );
    const user = await createAdminUser(c.env.DB, body);
    return c.json({ ok: true, user }, 201);
  });

  app.patch('/api/admin/users/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const body = await parseJson(
      c.req.raw,
      z.object({
        status: z.enum(['active', 'disabled']).optional(),
        role: z.enum(['admin', 'member']).optional(),
        roleId: z.number().int().positive().optional(),
        password: z.string().min(6).optional()
      })
    );
    await setUserStatusOrRole(c.env.DB, c.get('user').id, id, body);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/users/:id', async (c) => {
    const id = Number(c.req.param('id'));
    await deleteAdminUser(c.env.DB, c.get('user').id, id);
    return c.json({ ok: true });
  });

  app.post('/api/admin/users/batch-delete', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1) })
    );
    const result = await batchDeleteAdminUsers(c.env.DB, c.get('user').id, body.ids);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/admin/users/:id/reset-send', async (c) => {
    const id = Number(c.req.param('id'));
    const resetAt = await resetUserSendQuota(c.env.DB, id);
    return c.json({ ok: true, resetAt });
  });

  app.get('/api/admin/users/:id/aliases', async (c) => {
    const id = Number(c.req.param('id'));
    const aliases = await listUserAliasesForAdmin(c.env.DB, id);
    return c.json({ ok: true, aliases });
  });

  app.delete('/api/admin/users/:id/aliases/:aliasId', async (c) => {
    const userId = Number(c.req.param('id'));
    const aliasId = Number(c.req.param('aliasId'));
    await deleteUserAliasForAdmin(c.env.DB, userId, aliasId);
    return c.json({ ok: true });
  });

  app.get('/api/admin/analytics', async (c) => {
    const analytics = await getAdminAnalytics(c.env.DB);
    return c.json({ ok: true, analytics });
  });

  app.get('/api/admin/email-directory', async (c) => {
    const directory = await listAdminEmailDirectory(c.env.DB);
    return c.json({ ok: true, directory });
  });

  app.post('/api/admin/emails/cleanup', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        sender: z.string().optional(),
        recipient: z.string().optional(),
        subject: z.string().optional(),
        ownerUserId: z.number().int().min(0).optional(),
        onlyDeleted: z.boolean().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        matchMode: z.enum(['eq', 'prefix', 'contains']).optional()
      })
    );
    const result = await cleanupAdminEmails(c.env, body);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/admin/brevo/check', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        keys: z.array(z.string()).optional()
      })
    );
    const diagnostics = await diagnoseBrevoKeys(c.env.DB, body.keys, deps?.brevoFetcher);
    return c.json({ ok: true, diagnostics });
  });

  app.post('/api/admin/brevo/test-send', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        fromAddress: z.string().email(),
        toAddress: z.string().email()
      })
    );
    const result = await sendBrevoDiagnosticTest(c.env.DB, body, deps?.brevoFetcher);
    return c.json({ ok: true, ...result });
  });

  app.get('/api/admin/invites', async (c) => {
    const invites = await listInviteCodes(c.env.DB);
    return c.json({ ok: true, invites });
  });

  app.post('/api/admin/invites', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        code: z.string().optional(),
        roleId: z.number().int().positive().nullable().optional(),
        maxUses: z.number().int().min(1).optional(),
        expiresInDays: z.number().int().min(1).optional(),
        expiresAt: z.string().nullable().optional()
      })
    );
    const invite = await createInviteCode(c.env.DB, body);
    return c.json({ ok: true, invite }, 201);
  });

  app.delete('/api/admin/invites/cleanup', async (c) => {
    const result = await cleanupUnusedInviteCodes(c.env.DB);
    return c.json({ ok: true, ...result });
  });

  app.get('/api/admin/invites/:id/history', async (c) => {
    const id = Number(c.req.param('id'));
    const history = await listInviteUsages(c.env.DB, id);
    return c.json({ ok: true, history });
  });

  app.delete('/api/admin/invites/:id', async (c) => {
    await deleteInviteCode(c.env.DB, Number(c.req.param('id')));
    return c.json({ ok: true });
  });

  // Inbound Simulator for testing OTP extraction / alias pause locally without Cloudflare DNS
  app.post('/api/admin/simulate-inbound', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        toAddress: z.string().email(),
        fromName: z.string().optional(),
        fromAddress: z.string().email(),
        subject: z.string().min(1),
        textBody: z.string().default(''),
        htmlBody: z.string().optional()
      })
    );
    const result = await ingestInboundEmail(c.env, body, { notificationFetcher: deps?.notificationFetcher });
    return c.json({ ok: true, ...result });
  });

  // WebSocket upgrade for live arrival push
  app.get('/ws', async (c) => {
    if (!c.env.REALTIME_HUB) {
      return c.text('Realtime hub unavailable', 503);
    }
    const id = c.env.REALTIME_HUB.idFromName('global-hub');
    const stub = c.env.REALTIME_HUB.get(id);
    return stub.fetch(c.req.raw);
  });

  // Static SPA fallback in production / wrangler assets
  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.text('Not Found', 404);
  });

  return app;
}
