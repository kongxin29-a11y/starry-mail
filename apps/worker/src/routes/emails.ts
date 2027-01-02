import { Hono } from 'hono';
import { MAX_HTML_BODY_CHARS, MAX_TEXT_BODY_CHARS, z, type MailboxFolder } from '@starry-mail/shared';
import { HttpError, getJwtSecret } from '../env.ts';
import { resolveInlineCidImagesInHtml, signExternalImagesInHtml } from '../lib/crypto.ts';
import { getEmailAttachmentBinary } from '../services/attachments.ts';
import {
  buildEmlExport,
  emptyTrash,
  getEmailDetailWithThread,
  listEmails,
  permanentDeleteEmails,
  restoreEmails,
  setEmailStar,
  setEmailsRead,
  setEmailsSpam,
  softDeleteEmails
} from '../services/message.ts';
import { saveDraftEmail, sendOutboundEmail } from '../services/send.ts';
import { translateEmailById } from '../services/translate.ts';
import { enforceRateLimit } from '../services/turnstile.ts';
import { logAudit, parseJson, parsePositiveIntId, type AppDeps, type AppEnv } from './shared.ts';

const VALID_MAILBOX_FOLDERS = new Set<MailboxFolder>([
  'unified',
  'otp',
  'unread',
  'starred',
  'sent',
  'drafts',
  'spam',
  'trash',
  'all'
]);

export function createEmailRoutes(deps?: AppDeps) {
  const app = new Hono<AppEnv>();

  app.get('/api/emails', async (c) => {
    const rawFolder = c.req.query('folder') || 'unified';
    if (!VALID_MAILBOX_FOLDERS.has(rawFolder as MailboxFolder)) {
      throw new HttpError(400, '无效邮箱目录', 'INVALID_FOLDER');
    }
    const folder = rawFolder as MailboxFolder;
    const aliasIdRaw = c.req.query('aliasId');
    const ownerUserIdRaw = c.req.query('ownerUserId');
    const allTypeRaw = c.req.query('allType');
    const memberOnly = c.req.query('memberOnly') === 'true';
    const customAliasOnly = c.req.query('customAliasOnly') === 'true';
    const sortRaw = c.req.query('sort');
    const q = c.req.query('q') || '';
    const rawLimit = Number(c.req.query('limit') || 50);
    const limit = Number.isFinite(rawLimit) ? Math.min(500, Math.max(1, Math.trunc(rawLimit))) : 50;
    const rawOffset = Number(c.req.query('offset') || 0);
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;
    const parsedAliasId = aliasIdRaw !== undefined && aliasIdRaw !== '' ? parsePositiveIntId(aliasIdRaw, '无效邮箱 ID') : undefined;
    let parsedOwnerUserId: number | undefined;
    if (ownerUserIdRaw !== undefined && ownerUserIdRaw !== '') {
      if (!/^\d+$/.test(ownerUserIdRaw)) {
        throw new HttpError(400, '无效用户 ID', 'INVALID_ID');
      }
      parsedOwnerUserId = Number(ownerUserIdRaw);
    }
    const user = c.get('user');

    const data = await listEmails(c.env.DB, user.id, user.role, {
      folder,
      aliasId: parsedAliasId,
      ownerUserId: parsedOwnerUserId,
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
    const id = parsePositiveIntId(c.req.param('id'), '无效邮件 ID');
    const user = c.get('user');
    const data = await getEmailDetailWithThread(c.env.DB, user.id, user.role, id);
    const secret = getJwtSecret(c.env);
    const signRecord = async <
      T extends {
        id: number;
        htmlBody?: string;
        attachments?: Array<{ id?: string; contentId?: string; downloadable?: boolean }>;
      }
    >(
      rec: T
    ): Promise<T> => {
      if (!rec?.htmlBody) return rec;
      const withCid = await resolveInlineCidImagesInHtml(rec.htmlBody, rec.id, rec.attachments, secret);
      return { ...rec, htmlBody: await signExternalImagesInHtml(withCid, secret) };
    };
    const [signedEmail, signedThread] = await Promise.all([
      signRecord(data.email),
      Promise.all(data.thread.map((item) => signRecord(item)))
    ]);
    return c.json({ ok: true, email: signedEmail, thread: signedThread });
  });

  app.get('/api/emails/:id/export', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效邮件 ID');
    const user = c.get('user');
    const eml = await buildEmlExport(c.env.DB, user.id, user.role, id);
    return new Response(eml.content, {
      headers: {
        'content-type': 'message/rfc822; charset=utf-8',
        'content-disposition': `attachment; filename="${encodeURIComponent(eml.filename)}"`,
        'x-content-type-options': 'nosniff'
      }
    });
  });

  app.get('/api/emails/:id/attachments/:attId', async (c) => {
    const emailId = parsePositiveIntId(c.req.param('id'), '无效邮件 ID');
    const attId = c.req.param('attId');
    const download = c.req.query('download') === '1';
    const user = c.get('user');
    const att = await getEmailAttachmentBinary(c.env, emailId, attId, user.id, user.role);
    const normalizedMime = (att.mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const safeInlineTypes = new Set([
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/gif',
      'image/webp',
      'image/avif',
      'image/bmp',
      'application/pdf',
      'text/plain'
    ]);
    const canInline =
      !download &&
      (safeInlineTypes.has(normalizedMime) ||
        normalizedMime.startsWith('audio/') ||
        normalizedMime.startsWith('video/'));
    const safeName = encodeURIComponent(att.filename);
    const disposition = canInline ? `inline; filename="${safeName}"` : `attachment; filename="${safeName}"`;
    const headers: Record<string, string> = {
      'content-type': normalizedMime,
      'content-disposition': disposition,
      'content-security-policy': "sandbox; default-src 'none'",
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff'
    };
    if (att.size > 0) {
      headers['content-length'] = String(att.size);
    }
    return new Response(att.body, { headers });
  });

  app.post('/api/emails/:id/translate', async (c) => {
    const user = c.get('user');
    await enforceRateLimit(`translate:${user.id}`, 30, 60_000, c.env.RATE_LIMIT_API);
    const id = parsePositiveIntId(c.req.param('id'), '无效邮件 ID');
    const raw = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const force = Boolean(raw?.force);
    const targetLang = typeof raw?.targetLang === 'string' ? raw.targetLang.slice(0, 16) : undefined;
    // Ignore client-supplied segments; always extract translatable content server-side
    const result = await translateEmailById(c.env.DB, user.id, user.role, id, {
      force,
      targetLang,
      env: c.env,
      fetcher: deps?.translateFetcher
    });
    return c.json({ ok: true, ...result });
  });

  app.post('/api/emails/send', async (c) => {
    await enforceRateLimit(`send:${c.get('user').id}`, 30, 60_000, c.env.RATE_LIMIT_API);
    const body = await parseJson(
      c.req.raw,
      z.object({
        fromAliasId: z.number().int().positive(),
        to: z.array(z.object({ address: z.string().email().max(254), name: z.string().max(128).optional() })).min(1).max(100),
        cc: z.array(z.object({ address: z.string().email().max(254), name: z.string().max(128).optional() })).max(100).optional(),
        bcc: z.array(z.object({ address: z.string().email().max(254), name: z.string().max(128).optional() })).max(100).optional(),
        subject: z.string().max(500).default(''),
        htmlBody: z.string().max(MAX_HTML_BODY_CHARS).optional(),
        textBody: z.string().max(MAX_TEXT_BODY_CHARS).optional(),
        attachments: z.array(z.object({ name: z.string().max(255), content: z.string().max(15 * 1024 * 1024) })).max(10).optional(),
        mode: z.enum(['shared', 'individual']).optional(),
        draftId: z.number().int().optional(),
        inReplyTo: z.string().max(500).optional(),
        referencesHeader: z.string().max(2000).optional()
      }),
      16 * 1024 * 1024
    );
    const result = await sendOutboundEmail(c.env, c.get('user').id, body, deps?.brevoFetcher);
    const recipients = body.to.map((r) => r.address).slice(0, 3).join(', ');
    const attNote = body.attachments?.length ? `（${body.attachments.length} 个附件）` : '';
    await logAudit(
      c,
      c.get('user'),
      'email.send',
      recipients,
      `从 ${result.email.aliasAddress} 发给 ${recipients}${body.to.length > 3 ? ` 等${body.to.length}人` : ''}，主题「${(body.subject || '无主题').slice(0, 40)}」${attNote}`
    );
    return c.json({ ok: true, ...result }, 201);
  });

  app.post('/api/emails/drafts', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({
        draftId: z.number().int().positive().optional(),
        fromAliasId: z.number().int().positive(),
        to: z.array(z.object({ address: z.string().max(254), name: z.string().max(128).optional() })).max(100).default([]),
        cc: z.array(z.object({ address: z.string().max(254), name: z.string().max(128).optional() })).max(100).optional(),
        bcc: z.array(z.object({ address: z.string().max(254), name: z.string().max(128).optional() })).max(100).optional(),
        subject: z.string().max(500).default(''),
        htmlBody: z.string().max(MAX_HTML_BODY_CHARS).optional(),
        textBody: z.string().max(MAX_TEXT_BODY_CHARS).optional()
      })
    );
    const draft = await saveDraftEmail(c.env.DB, c.get('user').id, body);
    return c.json({ ok: true, draft });
  });

  app.post('/api/emails/read', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1).max(200), isRead: z.boolean() })
    );
    const user = c.get('user');
    await setEmailsRead(c.env.DB, user.id, body.ids, body.isRead, user.role);
    return c.json({ ok: true });
  });

  app.post('/api/emails/spam', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1).max(200), isSpam: z.boolean() })
    );
    const user = c.get('user');
    const result = await setEmailsSpam(c.env.DB, user.id, body.ids, body.isSpam, user.role);
    return c.json({ ok: true, ...result });
  });

  app.patch('/api/emails/:id/star', async (c) => {
    const id = parsePositiveIntId(c.req.param('id'), '无效邮件 ID');
    const body = await parseJson(c.req.raw, z.object({ isStarred: z.boolean() }));
    const user = c.get('user');
    await setEmailStar(c.env.DB, user.id, id, body.isStarred, user.role);
    return c.json({ ok: true });
  });

  app.post('/api/emails/trash', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })
    );
    const user = c.get('user');
    const result = await softDeleteEmails(c.env.DB, user.id, user.role, body.ids);
    await logAudit(c, user, 'email.trash', `${body.ids.length} 封邮件`, `将 ${body.ids.length} 封邮件移入回收站`);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/emails/restore', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })
    );
    const user = c.get('user');
    const result = await restoreEmails(c.env.DB, user.id, user.role, body.ids);
    await logAudit(c, user, 'email.restore', `${body.ids.length} 封邮件`, `从回收站恢复 ${body.ids.length} 封邮件`);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/emails/permanent-delete', async (c) => {
    const body = await parseJson(
      c.req.raw,
      z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })
    );
    const user = c.get('user');
    const result = await permanentDeleteEmails(c.env, user.id, user.role, body.ids);
    await logAudit(c, user, 'email.permanent_delete', `${body.ids.length} 封邮件`, `彻底删除 ${body.ids.length} 封邮件`);
    return c.json({ ok: true, ...result });
  });

  app.delete('/api/emails/trash/empty', async (c) => {
    const result = await emptyTrash(c.env, c.get('user').id);
    await logAudit(c, c.get('user'), 'email.empty_trash', '回收站', `清空回收站（共 ${result.count} 封）`);
    return c.json({ ok: true, ...result });
  });

  return app;
}
