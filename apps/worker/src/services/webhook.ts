import type { EmailStatus } from '@starry-mail/shared';
import { HttpError, type Env } from '../env.ts';
import { timingSafeEqual } from '../lib/crypto.ts';
import { normalizeMessageId } from '../lib/brevo.ts';
import { pushRealtimeEvent } from '../lib/realtime.ts';

interface BrevoWebhookPayloadItem {
  event?: string;
  'message-id'?: string;
  messageId?: string;
  email?: string;
  reason?: string;
  date?: string;
}

const EVENT_STATUS_MAP: Record<string, EmailStatus> = {
  request: 'sent',
  sent: 'sent',
  delivered: 'delivered',
  opened: 'opened',
  unique_opened: 'opened',
  click: 'opened',
  deferred: 'deferred',
  soft_bounce: 'bounced',
  hard_bounce: 'bounced',
  blocked: 'bounced',
  invalid_email: 'failed',
  error: 'failed',
  spam: 'complained',
  complaint: 'complained'
};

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

  const events = Array.isArray(rawPayload)
    ? (rawPayload as BrevoWebhookPayloadItem[])
    : [rawPayload as BrevoWebhookPayloadItem];

  let updated = 0;

  for (const item of events) {
    if (!item || typeof item !== 'object') continue;
    const msgId = normalizeMessageId(item['message-id'] || item.messageId);
    if (!msgId) continue;

    const eventName = (item.event || '').trim().toLowerCase();
    const mappedStatus = EVENT_STATUS_MAP[eventName];
    if (!mappedStatus) continue;

    const emailRow = await env.DB.prepare('SELECT id, user_id FROM emails WHERE brevo_message_id = ?')
      .bind(msgId)
      .first<{ id: number; user_id: number }>();

    if (!emailRow) continue;

    const detail = item.reason
      ? `${eventName}: ${item.reason}`
      : item.email
      ? `${eventName} (${item.email})`
      : eventName;
    const parsedDate = item.date ? new Date(item.date) : null;
    const occurredAt =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString();

    await env.DB.prepare('UPDATE emails SET status = ?, provider_detail = ? WHERE id = ?')
      .bind(mappedStatus, detail, emailRow.id)
      .run();

    await env.DB.prepare('INSERT INTO email_events (email_id, event_type, detail, occurred_at) VALUES (?, ?, ?, ?)')
      .bind(emailRow.id, mappedStatus, detail, occurredAt)
      .run();

    await pushRealtimeEvent(
      env,
      emailRow.user_id,
      {
        type: 'email:status',
        payload: { emailId: emailRow.id, status: mappedStatus, detail }
      },
      { broadcastAdmins: true }
    );

    updated++;
  }

  return { updated };
}
