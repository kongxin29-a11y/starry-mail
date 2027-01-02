import type { EmailStatus } from '@starry-mail/shared';
import { HttpError, type Env } from '../env.ts';
import { timingSafeEqual } from '../lib/crypto.ts';
import { normalizeMessageId } from '../lib/brevo.ts';
import { chunk } from '../lib/db-utils.ts';
import { pushRealtimeEvent } from '../lib/realtime.ts';

interface BrevoWebhookPayloadItem {
  event?: string;
  'message-id'?: string;
  messageId?: string;
  email?: string;
  reason?: string;
  date?: string;
  ts_event?: number;
  ts?: number;
}

const EVENT_STATUS_MAP: Record<string, EmailStatus> = {
  request: 'sent',
  sent: 'sent',
  delivered: 'delivered',
  opened: 'opened',
  unique_opened: 'opened',
  click: 'opened',
  deferred: 'deferred',
  soft_bounce: 'deferred',
  hard_bounce: 'bounced',
  blocked: 'bounced',
  invalid_email: 'failed',
  error: 'failed',
  spam: 'complained',
  complaint: 'complained'
};

const RESEND_EVENT_STATUS_MAP: Record<string, EmailStatus> = {
  'email.sent': 'sent',
  'email.delivered': 'delivered',
  'email.delivery_delayed': 'deferred',
  'email.opened': 'opened',
  'email.clicked': 'opened',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
  'email.failed': 'failed'
};

const STATUS_PRIORITY: Record<EmailStatus, number> = {
  received: 0,
  draft: 0,
  queued: 1,
  sent: 1,
  deferred: 2,
  delivered: 3,
  opened: 4,
  bounced: 5,
  failed: 5,
  complained: 6
};

const MAX_WEBHOOK_BATCH = 200;

type MatchedEmailRow = { id: number; user_id: number; status: EmailStatus };

async function batchFindEmailsByProviderMessageIds(
  db: D1Database,
  provider: string,
  msgIds: string[]
): Promise<Map<string, MatchedEmailRow>> {
  const uniqueIds = Array.from(new Set(msgIds.filter(Boolean)));
  const found = new Map<string, MatchedEmailRow>();
  if (uniqueIds.length === 0) return found;

  for (const part of chunk(uniqueIds, 80)) {
    const placeholders = part.map(() => '?').join(',');
    const { results } = await db
      .prepare(
        `SELECT m.message_id AS msg_id, e.id, e.user_id, e.status
         FROM email_provider_messages m
         INNER JOIN emails e ON e.id = m.email_id
         WHERE m.provider = ? AND m.message_id IN (${placeholders})`
      )
      .bind(provider, ...part)
      .all<MatchedEmailRow & { msg_id: string }>();
    for (const r of results) {
      found.set(r.msg_id, { id: r.id, user_id: r.user_id, status: r.status });
    }
  }

  if (provider === 'brevo') {
    const missing = uniqueIds.filter((id) => !found.has(id));
    for (const part of chunk(missing, 80)) {
      const placeholders = part.map(() => '?').join(',');
      const { results } = await db
        .prepare(
          `SELECT brevo_message_id AS msg_id, id, user_id, status
           FROM emails
           WHERE brevo_message_id IN (${placeholders})`
        )
        .bind(...part)
        .all<MatchedEmailRow & { msg_id: string }>();
      for (const r of results) {
        if (!found.has(r.msg_id)) {
          found.set(r.msg_id, { id: r.id, user_id: r.user_id, status: r.status });
        }
      }
    }
  }
  return found;
}

async function findEmailByProviderMessageId(
  db: D1Database,
  provider: string,
  msgId: string
): Promise<MatchedEmailRow | null> {
  const map = await batchFindEmailsByProviderMessageIds(db, provider, [msgId]);
  return map.get(msgId) || null;
}

function statusesAtOrBelow(priority: number): string[] {
  return Object.entries(STATUS_PRIORITY)
    .filter(([, p]) => p < priority)
    .map(([status]) => status);
}

async function applyProviderStatusEvent(
  env: Env,
  provider: string,
  msgId: string,
  mappedStatus: EmailStatus,
  detail: string,
  eventKey: string,
  occurredAt: string,
  preloadedRow?: MatchedEmailRow | null
): Promise<boolean> {
  const emailRow =
    preloadedRow !== undefined
      ? preloadedRow
      : await findEmailByProviderMessageId(env.DB, provider, msgId);
  if (!emailRow) return false;

  const cleanDetail = detail.slice(0, 500);
  const insertRes = await env.DB.prepare(
    'INSERT OR IGNORE INTO email_events (email_id, event_type, detail, event_key, occurred_at) VALUES (?, ?, ?, ?, ?)'
  )
    .bind(emailRow.id, mappedStatus, cleanDetail, eventKey, occurredAt)
    .run();

  if (Number(insertRes.meta.changes || 0) !== 1) {
    return false;
  }

  const curPriority = STATUS_PRIORITY[emailRow.status] ?? 0;
  const nextPriority = STATUS_PRIORITY[mappedStatus] ?? 0;
  if (nextPriority > curPriority) {
    const lowerStatuses = statusesAtOrBelow(nextPriority);
    const placeholders = lowerStatuses.map(() => '?').join(',');
    const upd = await env.DB.prepare(
      `UPDATE emails SET status = ?, provider_detail = ? WHERE id = ? AND status IN (${placeholders})`
    )
      .bind(mappedStatus, cleanDetail, emailRow.id, ...lowerStatuses)
      .run();
    if (Number(upd.meta.changes || 0) === 1) {
      emailRow.status = mappedStatus;
      await pushRealtimeEvent(
        env,
        emailRow.user_id,
        {
          type: 'email:status',
          payload: { emailId: emailRow.id, status: mappedStatus, detail: cleanDetail }
        },
        { broadcastAdmins: true }
      );
    }
  }
  return true;
}

export async function processBrevoWebhook(
  env: Env,
  rawPayload: unknown,
  providedSecret?: string | null
): Promise<{ updated: number }> {
  const expectedSecret = env.BREVO_WEBHOOK_SECRET?.trim();
  if (!expectedSecret) {
    throw new HttpError(401, '未配置 BREVO_WEBHOOK_SECRET，拒绝 Webhook 请求', 'WEBHOOK_UNAUTHORIZED');
  }
  const enc = new TextEncoder();
  if (!providedSecret || !timingSafeEqual(enc.encode(providedSecret), enc.encode(expectedSecret))) {
    throw new HttpError(401, 'Webhook 密钥校验失败', 'WEBHOOK_UNAUTHORIZED');
  }

  if (rawPayload === null || typeof rawPayload !== 'object') {
    throw new HttpError(400, '无效的 Webhook 载荷格式', 'INVALID_WEBHOOK_PAYLOAD');
  }

  const events = (Array.isArray(rawPayload)
    ? (rawPayload as BrevoWebhookPayloadItem[])
    : [rawPayload as BrevoWebhookPayloadItem]
  ).slice(0, MAX_WEBHOOK_BATCH);

  const normalizedEvents: Array<{
    msgId: string;
    mappedStatus: EmailStatus;
    detail: string;
    eventKey: string;
    occurredAt: string;
  }> = [];

  for (const item of events) {
    if (!item || typeof item !== 'object') continue;
    const rawMsgId = item['message-id'] || item.messageId;
    const msgId = typeof rawMsgId === 'string' ? normalizeMessageId(rawMsgId) : null;
    if (!msgId) continue;

    const eventName = typeof item.event === 'string' ? item.event.trim().toLowerCase() : '';
    const mappedStatus = Object.hasOwn(EVENT_STATUS_MAP, eventName) ? EVENT_STATUS_MAP[eventName] : undefined;
    if (!mappedStatus) continue;

    const reasonText = typeof item.reason === 'string' ? item.reason : '';
    const emailText = typeof item.email === 'string' ? item.email : '';
    const detail = reasonText
      ? `${eventName}: ${reasonText}`
      : emailText
      ? `${eventName} (${emailText})`
      : eventName;
    const parsedDate = typeof item.date === 'string' ? new Date(item.date) : null;
    const rawTs = typeof item.ts_event === 'number' ? item.ts_event : typeof item.ts === 'number' ? item.ts : null;
    const parsedUnixDate =
      rawTs !== null && Number.isFinite(rawTs) && rawTs > 0
        ? new Date(rawTs > 1e12 ? rawTs : rawTs * 1000)
        : null;
    const resolvedDate =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate
        : parsedUnixDate && !Number.isNaN(parsedUnixDate.getTime())
        ? parsedUnixDate
        : null;
    const tsPart =
      item.ts_event != null
        ? String(item.ts_event)
        : item.ts != null
        ? String(item.ts)
        : resolvedDate
        ? resolvedDate.toISOString()
        : 'no-ts';
    const occurredAt = resolvedDate ? resolvedDate.toISOString() : new Date().toISOString();
    // Include raw eventName so distinct events (e.g. opened/click) at the same timestamp do not collide
    const eventKey = `brevo:${msgId}:${eventName}:${tsPart}:${emailText.toLowerCase()}:${reasonText.slice(0, 80)}`;
    normalizedEvents.push({ msgId, mappedStatus, detail, eventKey, occurredAt });
  }

  const matchedMap = await batchFindEmailsByProviderMessageIds(
    env.DB,
    'brevo',
    normalizedEvents.map((e) => e.msgId)
  );
  let updated = 0;
  for (const ev of normalizedEvents) {
    const ok = await applyProviderStatusEvent(
      env,
      'brevo',
      ev.msgId,
      ev.mappedStatus,
      ev.detail,
      ev.eventKey,
      ev.occurredAt,
      matchedMap.get(ev.msgId) ?? null
    );
    if (ok) updated += 1;
  }

  return { updated };
}

async function verifySvixSignature(
  rawBody: string,
  headers: Headers,
  signingSecret: string
): Promise<boolean> {
  const svixId = headers.get('svix-id') || '';
  const svixTs = headers.get('svix-timestamp') || '';
  const svixSig = headers.get('svix-signature') || '';
  if (!svixId || !svixTs || !svixSig) return false;
  if (!/^\d+$/.test(svixTs)) return false;
  const tsSec = Number.parseInt(svixTs, 10);
  if (Math.abs(Math.floor(Date.now() / 1000) - tsSec) > 300) return false;

  const secretRaw = signingSecret.startsWith('whsec_') ? signingSecret.slice(6) : signingSecret;
  let keyBytes: Uint8Array;
  try {
    const bin = atob(secretRaw);
    keyBytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  } catch {
    return false;
  }
  if (keyBytes.length === 0) return false;
  const key = await crypto.subtle.importKey('raw', keyBytes.buffer as ArrayBuffer, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign'
  ]);
  const signedContent = `${svixId}.${svixTs}.${rawBody}`;
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedContent));
  let binSig = '';
  for (const b of new Uint8Array(sigBuf)) binSig += String.fromCharCode(b);
  const expected = btoa(binSig);
  const enc = new TextEncoder();
  return svixSig.split(/\s+/).some((part) => {
    const [ver, val] = part.split(',');
    return ver === 'v1' && Boolean(val) && timingSafeEqual(enc.encode(val), enc.encode(expected));
  });
}

export async function processResendWebhook(
  env: Env,
  rawBody: string,
  headers: Headers
): Promise<{ updated: number }> {
  const secret = env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    throw new HttpError(401, '未配置 RESEND_WEBHOOK_SECRET，拒绝 Webhook 请求', 'WEBHOOK_UNAUTHORIZED');
  }
  const valid = await verifySvixSignature(rawBody, headers, secret);
  if (!valid) {
    throw new HttpError(401, 'Resend Webhook 签名校验失败', 'WEBHOOK_UNAUTHORIZED');
  }
  let payload: { type?: string; created_at?: string; data?: { email_id?: string; to?: string[] } };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    throw new HttpError(400, 'Invalid JSON payload', 'VALIDATION_ERROR');
  }
  const eventType = typeof payload?.type === 'string' ? payload.type.toLowerCase() : '';
  const mappedStatus = Object.hasOwn(RESEND_EVENT_STATUS_MAP, eventType)
    ? RESEND_EVENT_STATUS_MAP[eventType]
    : undefined;
  const rawEmailId = typeof payload?.data?.email_id === 'string' ? payload.data.email_id : '';
  const msgId = normalizeMessageId(rawEmailId);
  if (!mappedStatus || !msgId) return { updated: 0 };

  const createdAtStr = typeof payload?.created_at === 'string' ? payload.created_at : '';
  const firstTo = typeof payload?.data?.to?.[0] === 'string' ? payload.data.to[0] : '';
  const svixId = headers.get('svix-id') || createdAtStr || 'no-id';
  const occurredAt =
    createdAtStr && !Number.isNaN(new Date(createdAtStr).getTime())
      ? new Date(createdAtStr).toISOString()
      : new Date().toISOString();
  const detail = firstTo ? `${eventType} (${firstTo})` : eventType;
  const eventKey = `resend:${msgId}:${eventType}:${svixId}`;
  const ok = await applyProviderStatusEvent(env, 'resend', msgId, mappedStatus, detail, eventKey, occurredAt);
  return { updated: ok ? 1 : 0 };
}
