import type { EmailRecipient, EmailRecord } from '@starry-mail/shared';
import {
  MAX_HTML_BODY_CHARS,
  MAX_TEXT_BODY_CHARS,
  buildSnippet,
  normalizeEmailAddress,
  normalizeThreadKey,
  sanitizeHtmlBasic,
  splitAddressParts,
  stripHtml
} from '@starry-mail/shared';
import { HttpError, type Env } from '../env.ts';
import type { BrevoAttachmentPayload } from '../lib/brevo.ts';
import { chunk } from '../lib/db-utils.ts';
import { BrevoProvider, ResendProvider, dispatchWithFailover } from '../lib/mail-provider.ts';
import { pushRealtimeEvent } from '../lib/realtime.ts';
import { saveEmailAttachments, validateOutboundAttachments } from './attachments.ts';
import { ingestInboundEmail, mapEmailRow, resolvePlusBaseAddress, type EmailDbRow } from './message.ts';
import { resolveEffectiveRoleByUserId, userHasPermission } from './rbac.ts';
import { getBrevoApiKeys, getConfiguredDomains, getSettingsMap } from './settings-repo.ts';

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
  const settings = await getSettingsMap(env);
  if (settings.send_enabled === 'false') {
    throw new HttpError(403, '系统当前已暂停全站发信功能', 'SEND_DISABLED');
  }

  const senderName = (alias.label && alias.label !== 'Primary' ? alias.label : user?.name || '').trim();

  const normalizeList = (list?: EmailRecipient[]) =>
    (list || [])
      .map((r) => ({ ...r, address: normalizeEmailAddress(r.address) }))
      .filter((r) => Boolean(r.address));

  const toList = normalizeList(input.to);
  const ccList = normalizeList(input.cc);
  const bccList = normalizeList(input.bcc);
  const totalRecipients = toList.length + ccList.length + bccList.length;
  if (toList.length === 0) {
    throw new HttpError(400, '至少填写一个收件人邮箱', 'RECIPIENTS_EMPTY');
  }
  if (totalRecipients > 100) {
    throw new HttpError(400, '单封邮件最多添加 100 位收件人', 'TOO_MANY_RECIPIENTS');
  }
  let quotaSince: string | null = null;
  let needsAtomicQuotaReservation = false;
  if (role !== 'admin') {
    if (!userHasPermission(role, roleGroup, 'email:send') || roleGroup.sendMode === 'ban') {
      throw new HttpError(403, '当前权限组已禁止发信操作', 'SEND_FORBIDDEN');
    }
    if (roleGroup.sendMode === 'count' || roleGroup.sendMode === 'day') {
      if (roleGroup.sendLimit <= 0) {
        const label = roleGroup.sendMode === 'day' ? '今日' : '总计';
        throw new HttpError(
          403,
          `本次收件人数（${totalRecipients}）将超出${label}发信配额上限（${roleGroup.sendLimit}）`,
          'SEND_QUOTA_EXCEEDED'
        );
      }
      const todayIso = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
      const resetAt = user?.sent_reset_at || '';
      quotaSince =
        roleGroup.sendMode === 'day'
          ? resetAt && resetAt > todayIso
            ? resetAt
            : todayIso
          : resetAt || null;
      needsAtomicQuotaReservation = true;
    }
  }
  validateOutboundAttachments(input.attachments);

  const allTargets = Array.from(new Set([...toList, ...ccList, ...bccList].map((r) => r.address)));
  const lookupAddresses = Array.from(
    new Set(
      allTargets.flatMap((addr) => {
        const base = resolvePlusBaseAddress(addr);
        return base ? [addr, base] : [addr];
      })
    )
  );
  const existingAliasSet = new Set<string>();
  for (const part of chunk(lookupAddresses, 80)) {
    const targetPlaceholders = part.map(() => '?').join(',');
    const localAliases = await env.DB.prepare(
      `SELECT address FROM aliases WHERE address IN (${targetPlaceholders})`
    )
      .bind(...part)
      .all<{ address: string }>();
    for (const row of localAliases.results) {
      existingAliasSet.add(row.address);
    }
  }
  const localSet = new Set<string>(
    allTargets.filter((addr) => {
      if (existingAliasSet.has(addr)) return true;
      const base = resolvePlusBaseAddress(addr);
      return Boolean(base && existingAliasSet.has(base));
    })
  );
  const externalTargets = allTargets.filter((addr) => !localSet.has(addr));

  if (role !== 'admin' && roleGroup.sendMode === 'internal' && externalTargets.length > 0) {
    throw new HttpError(403, '当前权限组仅限站内互发，不可发送至外部邮箱', 'SEND_INTERNAL_ONLY');
  }

  if ((input.htmlBody || '').length > MAX_HTML_BODY_CHARS || (input.textBody || '').length > MAX_TEXT_BODY_CHARS) {
    throw new HttpError(413, '邮件正文超过允许的大小上限', 'BODY_TOO_LARGE');
  }
  const apiKeys = await getBrevoApiKeys(env);
  const internalDirect = settings.internal_direct_send !== 'false';
  const safeHtml = sanitizeHtmlBasic(input.htmlBody || '');
  const plainText = (input.textBody || '').trim() || stripHtml(safeHtml);
  const subject = (input.subject || '').replace(/[\r\n]+/g, ' ').trim() || '(无主题)';
  const threadKey = normalizeThreadKey(subject);
  const snippet = buildSnippet(plainText, safeHtml);
  const outboundMessageId = `<out-${crypto.randomUUID()}@starrymail.local>`;
  const inReplyTo = (input.inReplyTo || '').replace(/[\r\n]+/g, ' ').trim() || null;
  const referencesHeader = (input.referencesHeader || '').replace(/[\r\n]+/g, ' ').trim() || inReplyTo;
  const now = new Date().toISOString();

  // Atomically reserve quota slot before external provider call to close send-quota TOCTOU race
  let reservedEmailId: number | null = null;
  if (needsAtomicQuotaReservation) {
    const quotaWhere = quotaSince
      ? "user_id = ? AND direction = 'outbound' AND is_draft = 0 AND status != 'failed' AND created_at >= ?"
      : "user_id = ? AND direction = 'outbound' AND is_draft = 0 AND status != 'failed'";
    const quotaBinds = quotaSince ? [userId, quotaSince] : [userId];
    const reserveRes = await env.DB.prepare(
      `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_name, from_address, to_json, cc_json, bcc_json, subject, snippet, text_body, html_body, otp_code, is_read, is_starred, is_draft, status, brevo_message_id, provider_detail, message_id, in_reply_to, references_header, attachments_json, created_at)
       SELECT ?, ?, ?, ?, 'outbound', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, 0, 0, 'queued', NULL, '', ?, ?, ?, '[]', ?
       WHERE (SELECT COALESCE(SUM(
         (CASE WHEN json_valid(to_json) THEN json_array_length(to_json) ELSE 0 END) +
         (CASE WHEN json_valid(cc_json) THEN json_array_length(cc_json) ELSE 0 END) +
         (CASE WHEN json_valid(bcc_json) THEN json_array_length(bcc_json) ELSE 0 END)
       ), 0) FROM emails WHERE ${quotaWhere}) + ? <= ?`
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
        outboundMessageId,
        inReplyTo,
        referencesHeader,
        now,
        ...quotaBinds,
        totalRecipients,
        roleGroup.sendLimit
      )
      .run();
    if (Number(reserveRes.meta.changes || 0) !== 1) {
      const label = roleGroup.sendMode === 'day' ? '今日' : '总计';
      throw new HttpError(
        403,
        `本次收件人数（${totalRecipients}）将超出${label}发信配额上限（${roleGroup.sendLimit}）`,
        'SEND_QUOTA_EXCEEDED'
      );
    }
    reservedEmailId = Number(reserveRes.meta.last_row_id);
  }

  let brevoMessageIds: string[] = [];
  let usedProviderName = 'brevo';
  let status: EmailRecord['status'] = 'sent';
  let providerDetail = 'Accepted by Brevo Transactional API';

  const rawResendKeys = (settings.resend_api_key || '').trim() || (env.RESEND_API_KEY || '');
  const resendKeys = rawResendKeys
    .split(/[\s,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  const shouldUseExternalProvider = externalTargets.length > 0 || !internalDirect;
  try {
    if (shouldUseExternalProvider) {
      const threadHeaders: Record<string, string> = {};
      if (inReplyTo) threadHeaders['In-Reply-To'] = inReplyTo;
      if (referencesHeader) threadHeaders.References = referencesHeader;

      const extTo = internalDirect ? toList.filter((r) => !localSet.has(r.address)) : toList;
      const extCc = internalDirect ? ccList.filter((r) => !localSet.has(r.address)) : ccList;
      const extBcc = internalDirect ? bccList.filter((r) => !localSet.has(r.address)) : bccList;

      if (extTo.length > 0 || extCc.length > 0 || extBcc.length > 0) {
        if (apiKeys.length === 0 && resendKeys.length === 0) {
          throw new HttpError(400, '尚未配置任何可用发信通道（Brevo / Resend）', 'MAIL_PROVIDER_MISSING');
        }
        const onlyExternalBcc = extTo.length === 0 && extCc.length === 0 && extBcc.length > 0;
        const onlyExternalCc = extTo.length === 0 && extCc.length > 0;
        const result = await dispatchWithFailover(
          [new BrevoProvider(apiKeys), new ResendProvider(resendKeys)],
          {
            sender: { name: senderName || undefined, email: alias.address },
            // When only external Bcc exists, send individually; when only external Cc exists, promote to To so sender doesn't self-echo
            to: onlyExternalBcc ? extBcc : onlyExternalCc ? extCc : extTo,
            cc: onlyExternalBcc || onlyExternalCc ? [] : extCc,
            bcc: onlyExternalBcc ? [] : extBcc,
            replyTo: { name: senderName || undefined, email: alias.address },
            headers: threadHeaders,
            subject,
            htmlContent: safeHtml || undefined,
            textContent: plainText || undefined,
            attachments: input.attachments,
            mode: onlyExternalBcc ? 'individual' : input.mode || 'shared'
          },
          fetcher
        );
        brevoMessageIds = result.messageIds;
        usedProviderName = result.provider;
        providerDetail =
          result.provider === 'resend'
            ? 'Accepted by Resend API (fallback)'
            : 'Accepted by Brevo Transactional API';
      } else {
        status = 'delivered';
        providerDetail = 'Delivered internally to local domain alias';
      }
    } else {
      status = 'delivered';
      providerDetail = 'Delivered internally to local domain alias';
    }
  } catch (err) {
    if (reservedEmailId !== null) {
      const isUncertain =
        err instanceof HttpError &&
        (err.status === 504 || err.code.includes('UNCERTAIN') || err.code.includes('PARTIAL'));
      if (isUncertain) {
        // Keep quota reserved on 504/uncertain outcomes (status != 'failed') so retries cannot bypass limits
        await env.DB.prepare("UPDATE emails SET status = 'deferred', provider_detail = ? WHERE id = ?")
          .bind(err.message.slice(0, 500), reservedEmailId)
          .run()
          .catch(() => {});
      } else {
        await env.DB.prepare('DELETE FROM emails WHERE id = ?').bind(reservedEmailId).run().catch(() => {});
      }
    }
    throw err;
  }

  // Persist outbound record, provider message IDs, and event log immediately after dispatch
  // BEFORE local recipient ingestion so local failures can never discard accepted external sends.
  let emailId: number;
  if (reservedEmailId !== null) {
    await env.DB.prepare('UPDATE emails SET status = ?, brevo_message_id = ?, provider_detail = ? WHERE id = ?')
      .bind(status, brevoMessageIds[0] || null, providerDetail, reservedEmailId)
      .run();
    emailId = reservedEmailId;
  } else {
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
    emailId = Number(insert.meta.last_row_id);
  }
  await env.DB.prepare('INSERT INTO email_events (email_id, event_type, detail, occurred_at) VALUES (?, ?, ?, ?)')
    .bind(emailId, status, providerDetail, now)
    .run();

  for (const mid of brevoMessageIds) {
    if (!mid) continue;
    await env.DB.prepare(
      'INSERT OR IGNORE INTO email_provider_messages (provider, message_id, email_id, created_at) VALUES (?, ?, ?, ?)'
    )
      .bind(usedProviderName, mid, emailId, now)
      .run()
      .catch(() => {});
  }

  // Deliver to matching local aliases if any and track rejections
  const localRejections: string[] = [];
  if (internalDirect) {
    for (const recipientAddr of localSet) {
      try {
        const res = await ingestInboundEmail(
          env,
          {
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
          },
          { preloadedSettings: settings }
        );
        if (!res.accepted) {
          localRejections.push(`${recipientAddr}: ${res.reason}`);
        }
      } catch (localErr) {
        const msg = localErr instanceof Error ? localErr.message : String(localErr);
        localRejections.push(`${recipientAddr}: ${msg}`);
        console.warn('[send] local ingest failed after outbound persist', {
          emailId,
          recipientAddr,
          error: msg
        });
      }
    }
  }
  if (localRejections.length > 0 && externalTargets.length === 0 && localRejections.length === localSet.size) {
    status = 'failed';
    providerDetail = `Internal delivery rejected (${localRejections.join('; ')})`;
    await env.DB.prepare('UPDATE emails SET status = ?, provider_detail = ? WHERE id = ?')
      .bind(status, providerDetail, emailId)
      .run()
      .catch(() => {});
    await env.DB.prepare('INSERT INTO email_events (email_id, event_type, detail, occurred_at) VALUES (?, ?, ?, ?)')
      .bind(emailId, status, providerDetail, now)
      .run()
      .catch(() => {});
  }

  if (input.attachments && input.attachments.length > 0) {
    try {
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
    } catch (attErr) {
      // Outbound mail was already sent; degrade attachment persistence instead of discarding messageIds/events
      console.warn('[send] attachment persistence failed after outbound dispatch', {
        emailId,
        error: attErr instanceof Error ? attErr.message : String(attErr)
      });
      const fallbackMeta = input.attachments.map((att) => ({
        filename: (att.name || 'attachment').trim() || 'attachment',
        mimeType: guessMimeType(att.name),
        size: 0,
        downloadable: false
      }));
      await env.DB.prepare('UPDATE emails SET attachments_json = ? WHERE id = ?')
        .bind(JSON.stringify(fallbackMeta), emailId)
        .run()
        .catch(() => {});
    }
  }

  if (input.draftId) {
    await env.DB.prepare('DELETE FROM emails WHERE id = ? AND user_id = ? AND is_draft = 1')
      .bind(input.draftId, userId)
      .run();
  }

  const created = await env.DB.prepare('SELECT * FROM emails WHERE id = ?').bind(emailId).first<EmailDbRow>();
  if (!created) {
    throw new HttpError(500, '发信记录读取失败', 'INTERNAL_ERROR');
  }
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

  if ((input.htmlBody || '').length > MAX_HTML_BODY_CHARS || (input.textBody || '').length > MAX_TEXT_BODY_CHARS) {
    throw new HttpError(413, '草稿正文超过允许的大小上限', 'BODY_TOO_LARGE');
  }
  const safeHtml = sanitizeHtmlBasic(input.htmlBody || '');
  const textBody = input.textBody || stripHtml(safeHtml);
  const subject = input.subject || '';
  const snippet = buildSnippet(textBody, safeHtml);
  const now = new Date().toISOString();

  if (input.draftId) {
    const updateRes = await db
      .prepare(
        `UPDATE emails SET alias_id = ?, alias_address = ?, thread_key = ?, from_address = ?, to_json = ?, cc_json = ?, bcc_json = ?, subject = ?, snippet = ?, text_body = ?, html_body = ?, created_at = ?
         WHERE id = ? AND user_id = ? AND is_draft = 1`
      )
      .bind(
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
        now,
        input.draftId,
        userId
      )
      .run();

    if (Number(updateRes.meta.changes || 0) !== 1) {
      throw new HttpError(404, '草稿不存在或无权修改', 'DRAFT_NOT_FOUND');
    }

    const updated = await db
      .prepare('SELECT * FROM emails WHERE id = ? AND user_id = ? AND is_draft = 1')
      .bind(input.draftId, userId)
      .first<EmailDbRow>();
    if (!updated) {
      throw new HttpError(404, '草稿不存在或无权修改', 'DRAFT_NOT_FOUND');
    }
    return mapEmailRow(updated);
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

  const row = await db.prepare('SELECT * FROM emails WHERE id = ?').bind(Number(insert.meta.last_row_id)).first<EmailDbRow>();
  if (!row) {
    throw new HttpError(500, '草稿保存后读取失败', 'INTERNAL_ERROR');
  }
  return mapEmailRow(row);
}

/**
 * Sends transactional system mail (e.g. password reset OTP) via configured external providers
 * WITHOUT writing plaintext secrets into the user's Sent folder or consuming send quota.
 */
export async function sendSystemEmail(
  env: Env,
  toAddress: string,
  subject: string,
  textBody: string,
  fetcher?: typeof fetch
): Promise<boolean> {
  const target = normalizeEmailAddress(toAddress);
  if (!target) return false;
  const settings = await getSettingsMap(env);
  const apiKeys = await getBrevoApiKeys(env);
  const rawResendKeys = (settings.resend_api_key || '').trim() || (env.RESEND_API_KEY || '');
  const resendKeys = rawResendKeys
    .split(/[\s,;]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  if (apiKeys.length === 0 && resendKeys.length === 0) return false;

  const configuredDomains = await getConfiguredDomains(env.DB);
  const envDomain = (env.DOMAINS || '')
    .split(/[\s,;]+/)
    .map((d) => d.trim().toLowerCase().replace(/^@+/, ''))
    .filter(Boolean)[0];
  const adminDomain = configuredDomains[0] || envDomain || 'example.com';
  const rawAdmin = (env.ADMIN_EMAIL || '').replace(/[\r\n]+/g, '').trim().toLowerCase();
  const parsedAdmin = rawAdmin ? splitAddressParts(rawAdmin) : { localPart: '', domain: '' };
  const fromEmail = parsedAdmin.localPart
    ? `${parsedAdmin.localPart}@${parsedAdmin.domain || adminDomain}`
    : `noreply@${adminDomain}`;
  const siteName = (settings.site_name || env.SITE_NAME || 'StarryMail').replace(/[\r\n]+/g, ' ').trim();

  await dispatchWithFailover(
    [new BrevoProvider(apiKeys), new ResendProvider(resendKeys)],
    {
      sender: { name: siteName, email: fromEmail },
      to: [{ address: target }],
      subject: subject.replace(/[\r\n]+/g, ' ').trim(),
      textContent: textBody
    },
    fetcher
  );
  return true;
}
