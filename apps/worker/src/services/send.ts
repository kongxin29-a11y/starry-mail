import type { EmailRecipient, EmailRecord } from '@starry-mail/shared';
import {
  buildSnippet,
  normalizeEmailAddress,
  normalizeThreadKey,
  sanitizeHtmlBasic,
  stripHtml
} from '@starry-mail/shared';
import { HttpError, type Env } from '../env.ts';
import type { BrevoAttachmentPayload } from '../lib/brevo.ts';
import { BrevoProvider, ResendProvider, dispatchWithFailover } from '../lib/mail-provider.ts';
import { pushRealtimeEvent } from '../lib/realtime.ts';
import { saveEmailAttachments } from './attachments.ts';
import { ingestInboundEmail, mapEmailRow } from './message.ts';
import { resolveEffectiveRoleByUserId, userHasPermission } from './rbac.ts';
import { getBrevoApiKeys, getSettingsMap } from './settings-repo.ts';

function guessMimeType(filename: string): string {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    bmp: 'image/bmp',
    ico: 'image/x-icon',
    pdf: 'application/pdf',
    txt: 'text/plain; charset=utf-8',
    csv: 'text/csv; charset=utf-8',
    md: 'text/markdown; charset=utf-8',
    json: 'application/json',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    '7z': 'application/x-7z-compressed',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    mp4: 'video/mp4'
  };
  return map[ext] || 'application/octet-stream';
}

export interface SendMailInput {
  fromAliasId: number;
  to: EmailRecipient[];
  cc?: EmailRecipient[];
  bcc?: EmailRecipient[];
  subject: string;
  htmlBody?: string;
  textBody?: string;
  attachments?: BrevoAttachmentPayload[];
  mode?: 'shared' | 'individual';
  draftId?: number;
  inReplyTo?: string;
  referencesHeader?: string;
}

export async function sendOutboundEmail(
  env: Env,
  userId: number,
  input: SendMailInput,
  fetcher?: typeof fetch
): Promise<{ email: EmailRecord; messageIds: string[] }> {
  const alias = await env.DB.prepare('SELECT id, user_id, address, label FROM aliases WHERE id = ? AND user_id = ?')
    .bind(input.fromAliasId, userId)
    .first<{ id: number; user_id: number; address: string; label: string }>();

  if (!alias) {
    throw new HttpError(403, '无权使用该发信邮箱身份', 'ALIAS_FORBIDDEN');
  }

  const user = await env.DB.prepare('SELECT name, sent_reset_at FROM users WHERE id = ?')
    .bind(userId)
    .first<{ name: string; sent_reset_at: string | null }>();
  const { role, roleGroup } = await resolveEffectiveRoleByUserId(env.DB, userId);
  const { getSettingsMap } = await import('./settings-repo.ts');
  const sendSettings = await getSettingsMap(env.DB);
  if (sendSettings.send_enabled === 'false') {
    throw new HttpError(403, '系统当前已暂停全站发信功能', 'SEND_DISABLED');
  }

  if (role !== 'admin') {
    if (!userHasPermission(role, roleGroup, 'email:send') || roleGroup.sendMode === 'ban') {
      throw new HttpError(403, '当前权限组已禁止发信操作', 'SEND_FORBIDDEN');
    }
    if ((roleGroup.sendMode === 'count' || roleGroup.sendMode === 'day') && roleGroup.sendLimit > 0) {
      const todayIso = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
      const resetAt = user?.sent_reset_at || '';
      const since =
        roleGroup.sendMode === 'day'
          ? resetAt && resetAt > todayIso
            ? resetAt
            : todayIso
          : resetAt;

      const sentRow = since
        ? await env.DB.prepare(
            "SELECT COUNT(*) AS total FROM emails WHERE user_id = ? AND direction = 'outbound' AND is_draft = 0 AND created_at >= ?"
          )
            .bind(userId, since)
            .first<{ total: number }>()
        : await env.DB.prepare(
            "SELECT COUNT(*) AS total FROM emails WHERE user_id = ? AND direction = 'outbound' AND is_draft = 0"
          )
            .bind(userId)
            .first<{ total: number }>();

      if (Number(sentRow?.total || 0) >= roleGroup.sendLimit) {
        const label = roleGroup.sendMode === 'day' ? '今日' : '总计';
        throw new HttpError(403, `已达到${label}发信配额上限（${roleGroup.sendLimit} 封）`, 'SEND_QUOTA_EXCEEDED');
      }
    }
  }

  const senderName = (alias.label && alias.label !== 'Primary' ? alias.label : user?.name || '').trim();

  const normalizeList = (list?: EmailRecipient[]) =>
    (list || [])
      .map((r) => ({ ...r, address: normalizeEmailAddress(r.address) }))
      .filter((r) => Boolean(r.address));

  const toList = normalizeList(input.to);
  const ccList = normalizeList(input.cc);
  const bccList = normalizeList(input.bcc);
  if (toList.length === 0) {
    throw new HttpError(400, '至少填写一个收件人邮箱', 'RECIPIENTS_EMPTY');
  }

  const allTargets = [...toList, ...ccList, ...bccList].map((r) => r.address);
  const targetPlaceholders = allTargets.map(() => '?').join(',');
  const localAliases = await env.DB.prepare(
    `SELECT address FROM aliases WHERE address IN (${targetPlaceholders})`
  )
    .bind(...allTargets)
    .all<{ address: string }>();
  const localSet = new Set(localAliases.results.map((r) => r.address));
  const externalTargets = allTargets.filter((addr) => !localSet.has(addr));

  if (role !== 'admin' && roleGroup.sendMode === 'internal' && externalTargets.length > 0) {
    throw new HttpError(403, '当前权限组仅限站内互发，不可发送至外部邮箱', 'SEND_INTERNAL_ONLY');
  }

  const apiKeys = await getBrevoApiKeys(env.DB);
  const settings = await getSettingsMap(env.DB);
  const internalDirect = settings.internal_direct_send !== 'false';
  const safeHtml = sanitizeHtmlBasic(input.htmlBody || '');
  const plainText = (input.textBody || '').trim() || stripHtml(safeHtml);
  const subject = (input.subject || '').trim() || '(无主题)';
  const threadKey = normalizeThreadKey(subject);
  const snippet = buildSnippet(plainText, safeHtml);
  const outboundMessageId = `<out-${crypto.randomUUID()}@relaymail.local>`;
  const inReplyTo = (input.inReplyTo || '').trim() || null;
  const referencesHeader = (input.referencesHeader || '').trim() || inReplyTo;

  let brevoMessageIds: string[] = [];
  let status: EmailRecord['status'] = 'sent';
  let providerDetail = 'Accepted by Brevo Transactional API';

  const rawResendKeys = (settings.resend_api_key || '').trim() || (env.RESEND_API_KEY || '');
  const resendKeys = rawResendKeys
    .split(/[\s,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  const shouldUseExternalProvider =
    externalTargets.length > 0 || (!internalDirect && (apiKeys.length > 0 || resendKeys.length > 0));
  if (shouldUseExternalProvider) {
    const threadHeaders: Record<string, string> = {};
    if (inReplyTo) threadHeaders['In-Reply-To'] = inReplyTo;
    if (referencesHeader) threadHeaders.References = referencesHeader;

    const result = await dispatchWithFailover(
      [new BrevoProvider(apiKeys), new ResendProvider(resendKeys)],
      {
        sender: { name: senderName || undefined, email: alias.address },
        to: toList,
        cc: ccList,
        bcc: bccList,
        replyTo: { name: senderName || undefined, email: alias.address },
        headers: threadHeaders,
        subject,
        htmlContent: safeHtml || undefined,
        textContent: plainText || undefined,
        attachments: input.attachments,
        mode: input.mode || 'shared'
      },
      fetcher
    );
    brevoMessageIds = result.messageIds;
    providerDetail =
      result.provider === 'resend'
        ? 'Accepted by Resend API (fallback)'
        : 'Accepted by Brevo Transactional API';
  } else {
    status = 'delivered';
    providerDetail = 'Delivered internally to local domain alias';
  }

  // Deliver to matching local aliases if any
  for (const recipientAddr of localSet) {
    await ingestInboundEmail(env, {
      toAddress: recipientAddr,
      fromName: senderName,
      fromAddress: alias.address,
      subject,
      textBody: plainText,
      htmlBody: safeHtml,
      cc: ccList,
      messageId: outboundMessageId,
      inReplyTo: inReplyTo || undefined,
      referencesHeader: referencesHeader || undefined,
      attachments: (input.attachments || []).map((att) => ({
        filename: att.name,
        mimeType: guessMimeType(att.name),
        content: att.content
      }))
    });
  }

  const now = new Date().toISOString();

  const insert = await env.DB.prepare(
    `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_name, from_address, to_json, cc_json, bcc_json, subject, snippet, text_body, html_body, otp_code, is_read, is_starred, is_draft, status, brevo_message_id, provider_detail, message_id, in_reply_to, references_header, attachments_json, created_at)
     VALUES (?, ?, ?, ?, 'outbound', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, 0, 0, ?, ?, ?, ?, ?, ?, '[]', ?)`
  )
    .bind(
      userId,
      alias.id,
      alias.address,
      threadKey,
      senderName,
      alias.address,
      JSON.stringify(toList),
      JSON.stringify(ccList),
      JSON.stringify(bccList),
      subject,
      snippet,
      plainText,
      safeHtml,
      status,
      brevoMessageIds[0] || null,
      providerDetail,
      outboundMessageId,
      inReplyTo,
      referencesHeader,
      now
    )
    .run();

  const emailId = Number(insert.meta.last_row_id);
  if (input.attachments && input.attachments.length > 0) {
    const savedAtts = await saveEmailAttachments(
      env,
      emailId,
      input.attachments.map((att) => ({
        filename: att.name,
        mimeType: guessMimeType(att.name),
        content: att.content
      }))
    );
    await env.DB.prepare('UPDATE emails SET attachments_json = ? WHERE id = ?')
      .bind(JSON.stringify(savedAtts), emailId)
      .run();
  }
  await env.DB.prepare('INSERT INTO email_events (email_id, event_type, detail, occurred_at) VALUES (?, ?, ?, ?)')
    .bind(emailId, status, providerDetail, now)
    .run();

  if (input.draftId) {
    await env.DB.prepare('DELETE FROM emails WHERE id = ? AND user_id = ? AND is_draft = 1')
      .bind(input.draftId, userId)
      .run();
  }

  const created = await env.DB.prepare('SELECT * FROM emails WHERE id = ?').bind(emailId).first<any>();
  const email = mapEmailRow(created);

  await pushRealtimeEvent(
    env,
    userId,
    {
      type: 'email:new',
      payload: { id: email.id, userId, aliasId: email.aliasId, direction: 'outbound' }
    },
    { broadcastAdmins: true }
  );

  return { email, messageIds: brevoMessageIds };
}

export async function saveDraftEmail(
  db: D1Database,
  userId: number,
  input: {
    draftId?: number;
    fromAliasId: number;
    to: EmailRecipient[];
    cc?: EmailRecipient[];
    bcc?: EmailRecipient[];
    subject: string;
    htmlBody?: string;
    textBody?: string;
  }
): Promise<EmailRecord> {
  const alias = await db
    .prepare('SELECT id, address FROM aliases WHERE id = ? AND user_id = ?')
    .bind(input.fromAliasId, userId)
    .first<{ id: number; address: string }>();

  if (!alias) {
    throw new HttpError(403, '草稿关联邮箱无权限', 'ALIAS_FORBIDDEN');
  }

  const safeHtml = sanitizeHtmlBasic(input.htmlBody || '');
  const textBody = input.textBody || stripHtml(safeHtml);
  const subject = input.subject || '';
  const snippet = buildSnippet(textBody, safeHtml);
  const now = new Date().toISOString();

  if (input.draftId) {
    await db
      .prepare(
        `UPDATE emails SET alias_id = ?, alias_address = ?, from_address = ?, to_json = ?, cc_json = ?, bcc_json = ?, subject = ?, snippet = ?, text_body = ?, html_body = ?, created_at = ?
         WHERE id = ? AND user_id = ? AND is_draft = 1`
      )
      .bind(
        alias.id,
        alias.address,
        alias.address,
        JSON.stringify(input.to || []),
        JSON.stringify(input.cc || []),
        JSON.stringify(input.bcc || []),
        subject,
        snippet,
        textBody,
        safeHtml,
        now,
        input.draftId,
        userId
      )
      .run();

    const updated = await db.prepare('SELECT * FROM emails WHERE id = ?').bind(input.draftId).first<any>();
    if (updated) return mapEmailRow(updated);
  }

  const insert = await db
    .prepare(
      `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_name, from_address, to_json, cc_json, bcc_json, subject, snippet, text_body, html_body, otp_code, is_read, is_starred, is_draft, status, created_at)
       VALUES (?, ?, ?, ?, 'outbound', '', ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, 0, 1, 'draft', ?)`
    )
    .bind(
      userId,
      alias.id,
      alias.address,
      normalizeThreadKey(subject),
      alias.address,
      JSON.stringify(input.to || []),
      JSON.stringify(input.cc || []),
      JSON.stringify(input.bcc || []),
      subject,
      snippet,
      textBody,
      safeHtml,
      now
    )
    .run();

  const row = await db.prepare('SELECT * FROM emails WHERE id = ?').bind(Number(insert.meta.last_row_id)).first<any>();
  return mapEmailRow(row);
}
