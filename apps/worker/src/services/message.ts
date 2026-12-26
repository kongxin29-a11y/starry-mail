import type {
  AttachmentMeta,
  EmailEventItem,
  EmailRecipient,
  EmailRecord,
  EmailTranslation,
  MailboxFolder,
  UserRole
} from '@starry-mail/shared';
import {
  buildSnippet,
  extractOtpCode,
  normalizeEmailAddress,
  normalizeThreadKey,
  sanitizeHtmlBasic
} from '@starry-mail/shared';
import { HttpError, type Env } from '../env.ts';
import { buildSafeFtsQuery, canUseFts5 } from './message/search.ts';
import { chunk } from '../lib/db-utils.ts';
import { pushRealtimeEvent } from '../lib/realtime.ts';
import { deleteEmailAttachments, saveEmailAttachments, type AttachmentUploadInput } from './attachments.ts';
import { applyMailRulesOnInbound } from './extras.ts';
import { dispatchExternalInboundNotifications } from './notifications.ts';
import { isSenderBlockedByPatterns, resolveEffectiveRoleByUserId, userHasPermission } from './rbac.ts';
import { getConfiguredDomains, getSettingsMap } from './settings-repo.ts';

function asEnv(dbOrEnv: D1Database | Env): Env {
  return 'DB' in dbOrEnv ? dbOrEnv : { DB: dbOrEnv };
}

export function resolvePlusBaseAddress(address: string): string | null {
  const atIdx = address.indexOf('@');
  if (atIdx <= 0) return null;
  const local = address.slice(0, atIdx);
  const plusIdx = local.indexOf('+');
  if (plusIdx <= 0) return null;
  return `${local.slice(0, plusIdx)}${address.slice(atIdx)}`;
}

interface EmailDbRow {
  id: number;
  user_id: number;
  owner_email?: string | null;
  owner_name?: string | null;
  owner_role?: UserRole | null;
  alias_id: number;
  alias_address: string;
  alias_is_primary?: number | null;
  thread_key: string;
  direction: 'inbound' | 'outbound';
  from_name: string;
  from_address: string;
  to_json: string;
  cc_json: string;
  bcc_json: string;
  subject: string;
  snippet: string;
  text_body: string;
  html_body: string;
  otp_code: string | null;
  is_read: number;
  is_starred: number;
  is_draft: number;
  is_spam?: number;
  spam_reason?: string | null;
  status: EmailRecord['status'];
  brevo_message_id: string | null;
  provider_detail: string | null;
  message_id?: string | null;
  in_reply_to?: string | null;
  references_header?: string | null;
  attachments_json: string;
  translation_json: string | null;
  deleted_at: string | null;
  created_at: string;
}

interface EventDbRow {
  id: number;
  email_id: number;
  event_type: string;
  detail: string;
  occurred_at: string;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapEmailRow(row: EmailDbRow, events?: EmailEventItem[]): EmailRecord {
  return {
    id: row.id,
    userId: row.user_id,
    ownerEmail: row.owner_email ?? null,
    ownerName: row.owner_name ?? null,
    ownerRole: row.owner_role ?? null,
    aliasId: row.alias_id,
    aliasAddress: row.alias_address,
    aliasIsPrimary:
      typeof row.alias_is_primary === 'number' ? row.alias_is_primary === 1 : null,
    threadKey: row.thread_key,
    direction: row.direction,
    fromName: row.from_name,
    fromAddress: row.from_address,
    toList: safeJsonParse<EmailRecipient[]>(row.to_json, []),
    ccList: safeJsonParse<EmailRecipient[]>(row.cc_json, []),
    bccList: safeJsonParse<EmailRecipient[]>(row.bcc_json, []),
    subject: row.subject,
    snippet: row.snippet,
    textBody: row.text_body,
    htmlBody: row.html_body,
    otpCode: row.otp_code,
    isRead: row.is_read === 1,
    isStarred: row.is_starred === 1,
    isDraft: row.is_draft === 1,
    isSpam: row.is_spam === 1,
    spamReason: row.spam_reason ?? null,
    status: row.status,
    brevoMessageId: row.brevo_message_id,
    providerDetail: row.provider_detail,
    externalMessageId: row.message_id ?? null,
    inReplyTo: row.in_reply_to ?? null,
    referencesHeader: row.references_header ?? null,
    attachments: safeJsonParse<AttachmentMeta[]>(row.attachments_json, []),
    events,
    translation: row.translation_json ? safeJsonParse<EmailTranslation | null>(row.translation_json, null) : null,
    deletedAt: row.deleted_at,
    createdAt: row.created_at
  };
}

export interface FolderCounts {
  unifiedUnread: number;
  otpCount: number;
  unreadCount: number;
  starredCount: number;
  sentCount: number;
  draftCount: number;
  spamCount: number;
  trashCount: number;
}

export async function getFolderCounts(db: D1Database, userId: number): Promise<FolderCounts> {
  const row = await db
    .prepare(
      `SELECT
        SUM(CASE WHEN deleted_at IS NULL AND is_draft = 0 AND is_spam = 0 AND is_read = 0 THEN 1 ELSE 0 END) AS unread_count,
        SUM(CASE WHEN deleted_at IS NULL AND is_draft = 0 AND is_spam = 0 AND otp_code IS NOT NULL THEN 1 ELSE 0 END) AS otp_count,
        SUM(CASE WHEN deleted_at IS NULL AND is_draft = 0 AND is_spam = 0 AND is_starred = 1 THEN 1 ELSE 0 END) AS starred_count,
        SUM(CASE WHEN deleted_at IS NULL AND is_draft = 0 AND direction = 'outbound' THEN 1 ELSE 0 END) AS sent_count,
        SUM(CASE WHEN deleted_at IS NULL AND is_draft = 1 THEN 1 ELSE 0 END) AS draft_count,
        SUM(CASE WHEN deleted_at IS NULL AND is_draft = 0 AND is_spam = 1 THEN 1 ELSE 0 END) AS spam_count,
        SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS trash_count
       FROM emails
       WHERE user_id = ?`
    )
    .bind(userId)
    .first<{
      unread_count: number | null;
      otp_count: number | null;
      starred_count: number | null;
      sent_count: number | null;
      draft_count: number | null;
      spam_count: number | null;
      trash_count: number | null;
    }>();

  const unread = Number(row?.unread_count || 0);
  return {
    unifiedUnread: unread,
    otpCount: Number(row?.otp_count || 0),
    unreadCount: unread,
    starredCount: Number(row?.starred_count || 0),
    sentCount: Number(row?.sent_count || 0),
    draftCount: Number(row?.draft_count || 0),
    spamCount: Number(row?.spam_count || 0),
    trashCount: Number(row?.trash_count || 0)
  };
}

export async function listEmails(
  db: D1Database,
  userId: number,
  role: UserRole,
  options: {
    folder: MailboxFolder;
    aliasId?: number;
    ownerUserId?: number;
    allType?: 'all' | 'inbound' | 'outbound' | 'trash' | 'noone';
    memberOnly?: boolean;
    customAliasOnly?: boolean;
    sort?: 'asc' | 'desc';
    q?: string;
    limit?: number;
    offset?: number;
  }
): Promise<{ items: EmailRecord[]; total: number; counts: FolderCounts }> {
  if (options.folder === 'all' && role !== 'admin') {
    throw new HttpError(403, '仅管理员可查看全站邮件', 'FORBIDDEN');
  }

  const isAdminAll = options.folder === 'all';
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (!isAdminAll) {
    conditions.push('e.user_id = ?');
    params.push(userId);
  } else if (options.ownerUserId && options.ownerUserId > 0) {
    conditions.push('e.user_id = ?');
    params.push(options.ownerUserId);
  }

  switch (options.folder) {
    case 'unified':
      conditions.push('e.deleted_at IS NULL AND e.is_draft = 0 AND e.is_spam = 0');
      break;
    case 'otp':
      conditions.push('e.deleted_at IS NULL AND e.is_draft = 0 AND e.is_spam = 0 AND e.otp_code IS NOT NULL');
      break;
    case 'unread':
      conditions.push('e.deleted_at IS NULL AND e.is_draft = 0 AND e.is_spam = 0 AND e.is_read = 0');
      break;
    case 'starred':
      conditions.push('e.deleted_at IS NULL AND e.is_draft = 0 AND e.is_spam = 0 AND e.is_starred = 1');
      break;
    case 'sent':
      conditions.push("e.deleted_at IS NULL AND e.is_draft = 0 AND e.direction = 'outbound'");
      break;
    case 'drafts':
      conditions.push('e.deleted_at IS NULL AND e.is_draft = 1');
      break;
    case 'spam':
      conditions.push('e.deleted_at IS NULL AND e.is_draft = 0 AND e.is_spam = 1');
      break;
    case 'trash':
      conditions.push('e.deleted_at IS NOT NULL');
      break;
    case 'all':
      conditions.push('e.is_draft = 0');
      if (options.allType === 'inbound') {
        conditions.push("e.direction = 'inbound' AND e.deleted_at IS NULL");
      } else if (options.allType === 'outbound') {
        conditions.push("e.direction = 'outbound' AND e.deleted_at IS NULL");
      } else if (options.allType === 'trash') {
        conditions.push('e.deleted_at IS NOT NULL');
      } else if (options.allType === 'noone') {
        conditions.push('e.user_id = 0 AND e.deleted_at IS NULL');
      }
      break;
  }

  if (options.aliasId) {
    conditions.push('e.alias_id = ?');
    params.push(options.aliasId);
  }
  if (isAdminAll && options.memberOnly) {
    conditions.push("u.role = 'member'");
  }
  if (isAdminAll && options.customAliasOnly) {
    conditions.push('a.is_primary = 0');
  }

  const rawQueryText = (options.q || '').trim();
  if (rawQueryText) {
    const freeTokens: string[] = [];
    for (const token of rawQueryText.split(/\s+/)) {
      const lower = token.toLowerCase();
      if (lower.startsWith('from:') && token.length > 5) {
        const val = `%${token.slice(5)}%`;
        conditions.push('(e.from_address LIKE ? OR e.from_name LIKE ?)');
        params.push(val, val);
      } else if (lower.startsWith('to:') && token.length > 3) {
        const val = `%${token.slice(3)}%`;
        conditions.push('(e.alias_address LIKE ? OR e.to_json LIKE ?)');
        params.push(val, val);
      } else if (lower === 'has:attachment') {
        conditions.push("e.attachments_json IS NOT NULL AND e.attachments_json != '[]'");
      } else if (lower === 'is:unread') {
        conditions.push('e.is_read = 0');
      } else if (lower === 'is:starred') {
        conditions.push('e.is_starred = 1');
      } else if (lower.startsWith('after:') && /^\d{4}-\d{2}-\d{2}$/.test(token.slice(6))) {
        conditions.push('e.created_at >= ?');
        params.push(token.slice(6));
      } else {
        freeTokens.push(token);
      }
    }
    const queryText = freeTokens.join(' ').trim();
    if (queryText) {
      const pattern = `%${queryText}%`;
      const ftsQuery = buildSafeFtsQuery(queryText);
      const ftsReady = await canUseFts5(db, ftsQuery);
      if (ftsReady) {
        if (isAdminAll) {
          conditions.push(
            "(e.id IN (SELECT rowid FROM emails_fts WHERE emails_fts MATCH ?) OR e.alias_address LIKE ? OR e.to_json LIKE ? OR e.otp_code LIKE ? OR COALESCE(u.email, '') LIKE ? OR COALESCE(u.name, '') LIKE ?)"
          );
          params.push(ftsQuery, pattern, pattern, pattern, pattern, pattern);
        } else {
          conditions.push(
            '(e.id IN (SELECT rowid FROM emails_fts WHERE emails_fts MATCH ?) OR e.alias_address LIKE ? OR e.to_json LIKE ? OR e.otp_code LIKE ?)'
          );
          params.push(ftsQuery, pattern, pattern, pattern);
        }
      } else if (isAdminAll) {
        conditions.push(
          "(e.subject LIKE ? OR e.from_address LIKE ? OR e.from_name LIKE ? OR e.alias_address LIKE ? OR e.to_json LIKE ? OR e.snippet LIKE ? OR e.otp_code LIKE ? OR COALESCE(u.email, '') LIKE ? OR COALESCE(u.name, '') LIKE ?)"
        );
        params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
      } else {
        conditions.push(
          '(e.subject LIKE ? OR e.from_address LIKE ? OR e.from_name LIKE ? OR e.alias_address LIKE ? OR e.to_json LIKE ? OR e.snippet LIKE ? OR e.otp_code LIKE ?)'
        );
        params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
      }
    }
  }

  const fromClause = isAdminAll
    ? 'FROM emails e LEFT JOIN users u ON u.id = e.user_id LEFT JOIN aliases a ON a.id = e.alias_id'
    : 'FROM emails e';
  const baseListCols =
    options.folder === 'drafts'
      ? 'e.*'
      : `e.id, e.user_id, e.alias_id, e.alias_address, e.thread_key, e.direction, e.from_name, e.from_address,
         e.to_json, e.cc_json, e.bcc_json, e.subject, e.snippet, '' AS text_body, '' AS html_body,
         e.otp_code, e.is_read, e.is_starred, e.is_draft, e.is_spam, e.spam_reason, e.status,
         e.brevo_message_id, e.provider_detail, e.message_id, e.in_reply_to, e.references_header,
         e.attachments_json, e.translation_json, e.deleted_at, e.created_at`;
  const selectFields = isAdminAll
    ? `${baseListCols}, u.email AS owner_email, u.name AS owner_name, u.role AS owner_role, a.is_primary AS alias_is_primary`
    : baseListCols;
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(200, Math.max(1, options.limit || 50));
  const offset = Math.max(0, options.offset || 0);
  const sortDir = options.sort === 'asc' ? 'ASC' : 'DESC';
  const orderClause = isAdminAll
    ? `ORDER BY e.created_at ${sortDir}, e.id ${sortDir}`
    : `ORDER BY COALESCE(e.deleted_at, e.created_at) DESC, e.id DESC`;

  const [countRow, { results }, counts] = await Promise.all([
    db
      .prepare(`SELECT COUNT(*) as total ${fromClause} ${whereClause}`)
      .bind(...params)
      .first<{ total: number }>(),
    db
      .prepare(
        `SELECT ${selectFields} ${fromClause} ${whereClause}
         ${orderClause}
         LIMIT ? OFFSET ?`
      )
      .bind(...params, limit, offset)
      .all<EmailDbRow>(),
    getFolderCounts(db, userId)
  ]);

  return {
    items: results.map((row) => mapEmailRow(row)),
    total: Number(countRow?.total || 0),
    counts
  };
}

export async function getEmailDetailWithThread(
  db: D1Database,
  userId: number,
  role: UserRole,
  emailId: number
): Promise<{ email: EmailRecord; thread: EmailRecord[] }> {
  const row = await db
    .prepare(
      `SELECT e.*, u.email AS owner_email, u.name AS owner_name
       FROM emails e
       LEFT JOIN users u ON u.id = e.user_id
       WHERE e.id = ?`
    )
    .bind(emailId)
    .first<EmailDbRow>();
  if (!row || (row.user_id !== userId && role !== 'admin')) {
    throw new HttpError(404, '邮件不存在', 'EMAIL_NOT_FOUND');
  }

  // Mark read on open for owner
  if (row.user_id === userId && row.is_read === 0 && !row.deleted_at) {
    await db.prepare('UPDATE emails SET is_read = 1 WHERE id = ?').bind(emailId).run();
    row.is_read = 1;
  }

  const [{ results: eventRows }, threadQueryRes] = await Promise.all([
    db
      .prepare('SELECT * FROM email_events WHERE email_id = ? ORDER BY id ASC')
      .bind(emailId)
      .all<EventDbRow>(),
    !row.deleted_at && row.is_draft === 0
      ? db
          .prepare(
            `SELECT * FROM emails
             WHERE user_id = ? AND thread_key = ? AND deleted_at IS NULL AND is_draft = 0
             ORDER BY created_at ASC, id ASC`
          )
          .bind(row.user_id, row.thread_key)
          .all<EmailDbRow>()
      : Promise.resolve(null)
  ]);

  const events: EmailEventItem[] = eventRows.map((ev) => ({
    id: ev.id,
    emailId: ev.email_id,
    eventType: ev.event_type,
    detail: ev.detail,
    occurredAt: ev.occurred_at
  }));

  const thread: EmailRecord[] = threadQueryRes
    ? threadQueryRes.results.map((item) => mapEmailRow(item))
    : [mapEmailRow(row, events)];

  return {
    email: mapEmailRow(row, events),
    thread
  };
}

export async function setEmailsRead(db: D1Database, userId: number, ids: number[], isRead: boolean): Promise<void> {
  if (ids.length === 0) return;
  for (const part of chunk(ids, 80)) {
    const placeholders = part.map(() => '?').join(',');
    await db
      .prepare(`UPDATE emails SET is_read = ? WHERE user_id = ? AND id IN (${placeholders})`)
      .bind(isRead ? 1 : 0, userId, ...part)
      .run();
  }
}

export async function setEmailStar(db: D1Database, userId: number, id: number, isStarred: boolean): Promise<void> {
  await db
    .prepare('UPDATE emails SET is_starred = ? WHERE user_id = ? AND id = ?')
    .bind(isStarred ? 1 : 0, userId, id)
    .run();
}

export async function softDeleteEmails(
  db: D1Database,
  userId: number,
  role: UserRole,
  ids: number[]
): Promise<{ count: number }> {
  if (ids.length === 0) return { count: 0 };
  if (role !== 'admin') {
    const { roleGroup } = await resolveEffectiveRoleByUserId(db, userId);
    if (!userHasPermission(role, roleGroup, 'email:trash_restore')) {
      throw new HttpError(403, '当前身份组无权删除或恢复邮件', 'PERMISSION_DENIED');
    }
  }
  const now = new Date().toISOString();
  let count = 0;
  for (const part of chunk(ids, 80)) {
    const placeholders = part.map(() => '?').join(',');
    const res =
      role === 'admin'
        ? await db
            .prepare(`UPDATE emails SET deleted_at = ? WHERE id IN (${placeholders}) AND deleted_at IS NULL`)
            .bind(now, ...part)
            .run()
        : await db
            .prepare(
              `UPDATE emails SET deleted_at = ? WHERE user_id = ? AND id IN (${placeholders}) AND deleted_at IS NULL`
            )
            .bind(now, userId, ...part)
            .run();
    count += Number(res.meta.changes || 0);
  }

  return { count };
}

export async function restoreEmails(
  db: D1Database,
  userId: number,
  role: UserRole,
  ids: number[]
): Promise<{ count: number }> {
  if (ids.length === 0) return { count: 0 };
  if (role !== 'admin') {
    const { roleGroup } = await resolveEffectiveRoleByUserId(db, userId);
    if (!userHasPermission(role, roleGroup, 'email:trash_restore')) {
      throw new HttpError(403, '当前身份组无权删除或恢复邮件', 'PERMISSION_DENIED');
    }
  }
  let count = 0;
  for (const part of chunk(ids, 80)) {
    const placeholders = part.map(() => '?').join(',');
    const res =
      role === 'admin'
        ? await db
            .prepare(`UPDATE emails SET deleted_at = NULL WHERE id IN (${placeholders}) AND deleted_at IS NOT NULL`)
            .bind(...part)
            .run()
        : await db
            .prepare(
              `UPDATE emails SET deleted_at = NULL WHERE user_id = ? AND id IN (${placeholders}) AND deleted_at IS NOT NULL`
            )
            .bind(userId, ...part)
            .run();
    count += Number(res.meta.changes || 0);
  }

  return { count };
}

export async function permanentDeleteEmails(
  dbOrEnv: D1Database | Env,
  userId: number,
  role: UserRole,
  ids: number[]
): Promise<{ count: number }> {
  const env = asEnv(dbOrEnv);
  const db = env.DB;
  if (ids.length === 0) return { count: 0 };
  if (role !== 'admin') {
    const { roleGroup } = await resolveEffectiveRoleByUserId(db, userId);
    if (!userHasPermission(role, roleGroup, 'email:permanent_delete')) {
      throw new HttpError(403, '当前身份组无权彻底销毁邮件', 'PERMISSION_DENIED');
    }
  }
  let count = 0;
  for (const part of chunk(ids, 80)) {
    const placeholders = part.map(() => '?').join(',');
    const allowedRows =
      role === 'admin'
        ? await db.prepare(`SELECT id FROM emails WHERE id IN (${placeholders})`).bind(...part).all<{ id: number }>()
        : await db
            .prepare(`SELECT id FROM emails WHERE user_id = ? AND id IN (${placeholders})`)
            .bind(userId, ...part)
            .all<{ id: number }>();

    const targetIds = allowedRows.results.map((r) => r.id);
    if (targetIds.length === 0) continue;
    const targetPlaceholders = targetIds.map(() => '?').join(',');

    await deleteEmailAttachments(env, targetIds);
    await db.prepare(`DELETE FROM email_events WHERE email_id IN (${targetPlaceholders})`).bind(...targetIds).run();
    const res = await db
      .prepare(`DELETE FROM emails WHERE id IN (${targetPlaceholders})`)
      .bind(...targetIds)
      .run();
    count += Number(res.meta.changes || 0);
  }

  return { count };
}

export async function emptyTrash(dbOrEnv: D1Database | Env, userId: number): Promise<{ count: number }> {
  const env = asEnv(dbOrEnv);
  const db = env.DB;
  const { role, roleGroup } = await resolveEffectiveRoleByUserId(db, userId);
  if (role !== 'admin' && !userHasPermission(role, roleGroup, 'email:permanent_delete')) {
    throw new HttpError(403, '当前身份组无权清空回收站', 'PERMISSION_DENIED');
  }
  const { results } = await db
    .prepare('SELECT id FROM emails WHERE user_id = ? AND deleted_at IS NOT NULL')
    .bind(userId)
    .all<{ id: number }>();

  if (results.length === 0) return { count: 0 };
  const ids = results.map((r) => r.id);
  let count = 0;
  for (const part of chunk(ids, 80)) {
    const placeholders = part.map(() => '?').join(',');
    await deleteEmailAttachments(env, part);
    await db.prepare(`DELETE FROM email_events WHERE email_id IN (${placeholders})`).bind(...part).run();
    const res = await db.prepare(`DELETE FROM emails WHERE id IN (${placeholders})`).bind(...part).run();
    count += Number(res.meta.changes || 0);
  }
  return { count };
}

export async function purgeExpiredTrash(dbOrEnv: D1Database | Env, retentionDays = 30): Promise<number> {
  const env = asEnv(dbOrEnv);
  const db = env.DB;
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  const { results } = await db
    .prepare('SELECT id FROM emails WHERE deleted_at IS NOT NULL AND deleted_at < ?')
    .bind(cutoff)
    .all<{ id: number }>();

  if (results.length === 0) return 0;
  const ids = results.map((r) => r.id);
  let count = 0;
  for (const part of chunk(ids, 80)) {
    const placeholders = part.map(() => '?').join(',');
    await deleteEmailAttachments(env, part);
    await db.prepare(`DELETE FROM email_events WHERE email_id IN (${placeholders})`).bind(...part).run();
    const res = await db.prepare(`DELETE FROM emails WHERE id IN (${placeholders})`).bind(...part).run();
    count += Number(res.meta.changes || 0);
  }
  return count;
}

export interface InboundEmailInput {
  toAddress: string;
  fromName?: string;
  fromAddress: string;
  subject: string;
  textBody?: string;
  htmlBody?: string;
  cc?: EmailRecipient[];
  messageId?: string;
  inReplyTo?: string;
  referencesHeader?: string;
  headers?: {
    xSpamFlag?: string;
    xSpamStatus?: string;
    authenticationResults?: string;
  };
  attachments?: AttachmentUploadInput[];
}

export function classifyInboundSpam(input: InboundEmailInput): { isSpam: boolean; reason: string | null } {
  const xSpamFlag = (input.headers?.xSpamFlag || '').trim().toLowerCase();
  const xSpamStatus = (input.headers?.xSpamStatus || '').trim().toLowerCase();
  const authResults = (input.headers?.authenticationResults || '').trim().toLowerCase();

  if (xSpamFlag === 'yes' || xSpamFlag === 'true' || xSpamStatus.startsWith('yes')) {
    return { isSpam: true, reason: '上游网关反垃圾标记 (X-Spam)' };
  }
  if (/\bdmarc=fail\b/.test(authResults) && /\bspf=fail\b/.test(authResults)) {
    return { isSpam: true, reason: '发件人 SPF 与 DMARC 认证失败' };
  }
  const combined = `${input.subject || ''}\n${input.textBody || ''}`;
  if (
    /(claim\s+your\s+(free\s+)?(crypto|bitcoin|prize)|lottery\s+winner|urgent\s+wire\s+transfer|免费领取.*(大奖|比特币)|账户即将冻结.*点击)/i.test(
      combined
    )
  ) {
    return { isSpam: true, reason: '疑似钓鱼/垃圾营销关键词命中' };
  }
  return { isSpam: false, reason: null };
}

export async function setEmailsSpam(
  db: D1Database,
  userId: number,
  ids: number[],
  isSpam: boolean
): Promise<{ count: number }> {
  if (!ids.length) return { count: 0 };
  const placeholders = ids.map(() => '?').join(',');
  const res = await db
    .prepare(
      `UPDATE emails SET is_spam = ?, spam_reason = ? WHERE user_id = ? AND id IN (${placeholders})`
    )
    .bind(isSpam ? 1 : 0, isSpam ? '手动归类为垃圾邮件' : null, userId, ...ids)
    .run();
  return { count: Number(res.meta.changes || 0) };
}

export async function ingestInboundEmail(
  env: Env,
  input: InboundEmailInput,
  options?: { notificationFetcher?: typeof fetch }
): Promise<
  | { accepted: true; email: EmailRecord }
  | { accepted: false; reason: 'unknown_recipient' | 'alias_muted' | 'sender_blocked' | 'receive_disabled' }
> {
  const toAddress = normalizeEmailAddress(input.toAddress);
  const settings = await getSettingsMap(env.DB);
  if (settings.receive_enabled === 'false') {
    return { accepted: false, reason: 'receive_disabled' };
  }
  const fromAddress = normalizeEmailAddress(input.fromAddress);
  try {
    const globalBan = JSON.parse(settings.global_ban_senders_json || '[]') as string[];
    if (Array.isArray(globalBan) && globalBan.length > 0 && isSenderBlockedByPatterns(fromAddress, globalBan)) {
      return { accepted: false, reason: 'sender_blocked' };
    }
  } catch {
    // ignore malformed global ban list
  }
  let alias = await env.DB.prepare('SELECT id, user_id, address, status FROM aliases WHERE address = ?')
    .bind(toAddress)
    .first<{ id: number; user_id: number; address: string; status: 'active' | 'muted' }>();

  // Support RFC + subaddressing (e.g. user+amazon@domain -> user@domain)
  if (!alias) {
    const baseAddr = resolvePlusBaseAddress(toAddress);
    if (baseAddr) {
      alias = await env.DB.prepare('SELECT id, user_id, address, status FROM aliases WHERE address = ?')
        .bind(baseAddr)
        .first<{ id: number; user_id: number; address: string; status: 'active' | 'muted' }>();
    }
  }

  let targetUserId = 0;
  let targetAliasId = 0;
  let targetAddress = toAddress;

  if (alias) {
    if (alias.status === 'muted') {
      return { accepted: false, reason: 'alias_muted' };
    }
    const { roleGroup } = await resolveEffectiveRoleByUserId(env.DB, alias.user_id);
    if (isSenderBlockedByPatterns(fromAddress, roleGroup.banPatterns)) {
      return { accepted: false, reason: 'sender_blocked' };
    }
    targetUserId = alias.user_id;
    targetAliasId = alias.id;
    targetAddress = toAddress; // Keep full +subaddress if delivered via +tag
  } else {
    const domain = toAddress.split('@')[1] || '';
    const configuredDomains = await getConfiguredDomains(env.DB);
    if (settings.allow_catch_all === 'true' && configuredDomains.includes(domain)) {
      targetUserId = 0;
      targetAliasId = 0;
      targetAddress = toAddress;
    } else {
      return { accepted: false, reason: 'unknown_recipient' };
    }
  }

  const now = new Date().toISOString();
  const safeHtml = sanitizeHtmlBasic(input.htmlBody || '');
  const textBody = input.textBody || '';
  const subject = (input.subject || '').trim() || '(无主题)';
  let otpCode = settings.otp_auto_extract === 'false' ? null : extractOtpCode(subject, textBody, safeHtml);
  if (!otpCode && settings.otp_auto_extract !== 'false' && settings.workers_ai_otp_enabled === 'true' && env.AI) {
    try {
      const sample = `${subject}\n${(textBody || '').slice(0, 800)}`.trim();
      const aiRes = (await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
        messages: [
          {
            role: 'system',
            content:
              'Extract only the one-time verification code (OTP) from the email. Return ONLY the code (4-10 letters/digits), or NONE if there is no verification code.'
          },
          { role: 'user', content: sample }
        ],
        max_tokens: 16
      })) as { response?: string } | null;
      const rawCode = (aiRes?.response || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (rawCode && rawCode !== 'NONE' && /^[A-Z0-9]{4,10}$/.test(rawCode) && /\d/.test(rawCode)) {
        otpCode = rawCode;
      }
    } catch {
      // Graceful fallback if Workers AI fails or hits quota
    }
  }
  const snippet = buildSnippet(textBody, safeHtml);
  const threadKey = normalizeThreadKey(subject);
  const messageId = (input.messageId || '').trim() || `<in-${crypto.randomUUID()}@relaymail.local>`;
  const inReplyTo = (input.inReplyTo || '').trim() || null;
  const referencesHeader = (input.referencesHeader || '').trim() || null;
  const spamCheck = classifyInboundSpam(input);

  const insert = await env.DB.prepare(
    `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_name, from_address, to_json, cc_json, bcc_json, subject, snippet, text_body, html_body, otp_code, is_read, is_starred, is_draft, is_spam, spam_reason, status, message_id, in_reply_to, references_header, attachments_json, created_at)
     VALUES (?, ?, ?, ?, 'inbound', ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, 'received', ?, ?, ?, '[]', ?)`
  )
    .bind(
      targetUserId,
      targetAliasId,
      targetAddress,
      threadKey,
      (input.fromName || '').trim(),
      fromAddress,
      JSON.stringify([{ address: targetAddress }]),
      JSON.stringify(input.cc || []),
      subject,
      snippet,
      textBody,
      safeHtml,
      otpCode,
      spamCheck.isSpam ? 1 : 0,
      spamCheck.reason,
      messageId,
      inReplyTo,
      referencesHeader,
      now
    )
    .run();

  const newEmailId = Number(insert.meta.last_row_id);
  if (input.attachments && input.attachments.length > 0) {
    const savedAtts = await saveEmailAttachments(env, newEmailId, input.attachments);
    await env.DB.prepare('UPDATE emails SET attachments_json = ? WHERE id = ?')
      .bind(JSON.stringify(savedAtts), newEmailId)
      .run();
  }

  if (targetUserId > 0) {
    await applyMailRulesOnInbound(env.DB, targetUserId, newEmailId, {
      fromAddress,
      subject: input.subject || '',
      aliasAddress: targetAddress
    });
  }

  const row = await env.DB.prepare('SELECT * FROM emails WHERE id = ?')
    .bind(newEmailId)
    .first<EmailDbRow>();
  if (!row) {
    throw new HttpError(500, '入库邮件失败', 'INGEST_FAILED');
  }

  const email = mapEmailRow(row);
  await pushRealtimeEvent(
    env,
    targetUserId,
    {
      type: 'email:new',
      payload: {
        id: email.id,
        userId: targetUserId,
        aliasId: email.aliasId,
        aliasAddress: email.aliasAddress,
        fromAddress: email.fromAddress,
        subject: email.subject,
        otpCode: email.otpCode
      }
    },
    { broadcastAdmins: true }
  );

  await dispatchExternalInboundNotifications(env, email, options?.notificationFetcher);

  return { accepted: true, email };
}

export async function buildEmlExport(
  db: D1Database,
  userId: number,
  role: UserRole,
  emailId: number
): Promise<{ filename: string; content: string }> {
  const row = await db.prepare('SELECT * FROM emails WHERE id = ?').bind(emailId).first<EmailDbRow>();
  if (!row || (row.user_id !== userId && role !== 'admin')) {
    throw new HttpError(404, '邮件不存在', 'EMAIL_NOT_FOUND');
  }
  const stripHeader = (val: string) => val.replace(/[\r\n]+/g, ' ').trim();
  const encodeRfc2047 = (val: string) => {
    const clean = stripHeader(val);
    if (!clean || /^[\x20-\x7e]*$/.test(clean)) return clean;
    const bytes = new TextEncoder().encode(clean);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return `=?UTF-8?B?${btoa(bin)}?=`;
  };
  const email = mapEmailRow(row);
  const toHdr = email.toList
    .map((r) => (r.name ? `"${encodeRfc2047(r.name)}" <${stripHeader(r.address)}>` : stripHeader(r.address)))
    .join(', ');
  const ccHdr = email.ccList
    .map((r) => (r.name ? `"${encodeRfc2047(r.name)}" <${stripHeader(r.address)}>` : stripHeader(r.address)))
    .join(', ');
  const fromHdr = email.fromName
    ? `"${encodeRfc2047(email.fromName)}" <${stripHeader(email.fromAddress)}>`
    : stripHeader(email.fromAddress);
  const dateHdr = new Date(email.createdAt).toUTCString();
  const msgId = stripHeader(email.externalMessageId || `<mail-${email.id}@starrymail.local>`);
  const boundary = `----=_StarryMail_${email.id}_${Date.now()}`;

  const headers = [
    `Date: ${dateHdr}`,
    `From: ${fromHdr}`,
    `To: ${toHdr || stripHeader(email.aliasAddress)}`,
    ...(ccHdr ? [`Cc: ${ccHdr}`] : []),
    `Subject: ${encodeRfc2047(email.subject || '(No Subject)')}`,
    `Message-ID: ${msgId}`,
    ...(email.inReplyTo ? [`In-Reply-To: ${stripHeader(email.inReplyTo)}`] : []),
    ...(email.referencesHeader ? [`References: ${stripHeader(email.referencesHeader)}`] : []),
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`
  ];

  const lines = [
    ...headers,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    email.textBody || email.snippet || '',
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    email.htmlBody || `<pre>${email.textBody || email.snippet || ''}</pre>`,
    '',
    `--${boundary}--`,
    ''
  ];

  const safeSlug = (email.subject || `email-${email.id}`)
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '_')
    .slice(0, 48);
  return {
    filename: `${safeSlug || `email-${email.id}`}.eml`,
    content: lines.join('\r\n')
  };
}

export async function cleanupAdminEmails(
  env: Env,
  filters: {
    sender?: string;
    recipient?: string;
    subject?: string;
    ownerUserId?: number;
    onlyDeleted?: boolean;
    startDate?: string;
    endDate?: string;
    matchMode?: 'eq' | 'prefix' | 'contains';
  }
): Promise<{ deleted: number }> {
  const mode = filters.matchMode || 'contains';
  const wrap = (val: string) => {
    const clean = val.trim();
    if (mode === 'eq') return clean;
    if (mode === 'prefix') return `${clean}%`;
    return `%${clean}%`;
  };
  const op = mode === 'eq' ? '=' : 'LIKE';

  const conditions: string[] = ['is_draft = 0'];
  const params: unknown[] = [];

  if (filters.sender?.trim()) {
    conditions.push(`from_address ${op} ?`);
    params.push(wrap(filters.sender));
  }
  if (filters.recipient?.trim()) {
    const pat = wrap(filters.recipient);
    conditions.push(`(alias_address ${op} ? OR to_json LIKE ?)`);
    params.push(pat, `%${filters.recipient.trim()}%`);
  }
  if (filters.subject?.trim()) {
    conditions.push(`subject ${op} ?`);
    params.push(wrap(filters.subject));
  }
  if (typeof filters.ownerUserId === 'number' && filters.ownerUserId >= 0) {
    conditions.push('user_id = ?');
    params.push(filters.ownerUserId);
  }
  if (filters.onlyDeleted) {
    conditions.push('deleted_at IS NOT NULL');
  }
  if (filters.startDate?.trim()) {
    conditions.push('created_at >= ?');
    params.push(new Date(`${filters.startDate.trim()}T00:00:00.000Z`).toISOString());
  }
  if (filters.endDate?.trim()) {
    conditions.push('created_at <= ?');
    params.push(new Date(`${filters.endDate.trim()}T23:59:59.999Z`).toISOString());
  }

  if (conditions.length === 1) {
    throw new HttpError(400, '请至少填写一项清理筛选条件，防止误删全库邮件', 'CLEANUP_FILTER_REQUIRED');
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const { results } = await env.DB.prepare(`SELECT id FROM emails ${whereClause}`)
    .bind(...params)
    .all<{ id: number }>();

  if (results.length === 0) return { deleted: 0 };
  const ids = results.map((r) => r.id);
  let deleted = 0;
  for (const part of chunk(ids, 80)) {
    const placeholders = part.map(() => '?').join(',');
    await deleteEmailAttachments(env, part);
    await env.DB.prepare(`DELETE FROM email_events WHERE email_id IN (${placeholders})`).bind(...part).run();
    const res = await env.DB.prepare(`DELETE FROM emails WHERE id IN (${placeholders})`).bind(...part).run();
    deleted += Number(res.meta.changes || 0);
  }
  return { deleted };
}
