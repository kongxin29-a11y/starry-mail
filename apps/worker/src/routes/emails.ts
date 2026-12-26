import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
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
import { logAudit, parseJson, type AppDeps, type AppEnv } from './shared.ts';

export function createEmailRoutes(deps?: AppDeps) {
  const app = new Hono<AppEnv>();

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
    const headers: Record<string, string> = {
      'content-type': att.mimeType || 'application/octet-stream',
      'content-disposition': disposition,
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff'
    };
    if (att.size > 0) {
      headers['content-length'] = String(att.size);
    }
    return new Response(att.body, { headers });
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
    await logAudit(c, user, 'email.trash', `${body.ids.length} 封邮件`, `将 ${body.ids.length} 封邮件移入回收站`);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/emails/restore', async (c) => {
    const body = await parseJson(c.req.raw, z.object({ ids: z.array(z.number().int().positive()) }));
    const user = c.get('user');
    const result = await restoreEmails(c.env.DB, user.id, user.role, body.ids);
    await logAudit(c, user, 'email.restore', `${body.ids.length} 封邮件`, `从回收站恢复 ${body.ids.length} 封邮件`);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/emails/permanent-delete', async (c) => {
    const body = await parseJson(c.req.raw, z.object({ ids: z.array(z.number().int().positive()) }));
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
