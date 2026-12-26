import type { BrevoKeyDiagnostic, EmailRecipient } from '@starry-mail/shared';
import { HttpError } from '../env.ts';

export interface BrevoAttachmentPayload {
  name: string;
  content: string; // base64
}

export interface BrevoSendInput {
  sender: { name?: string; email: string };
  to: EmailRecipient[];
  cc?: EmailRecipient[];
  bcc?: EmailRecipient[];
  replyTo?: { name?: string; email: string };
  headers?: Record<string, string>;
  subject: string;
  htmlContent?: string;
  textContent?: string;
  attachments?: BrevoAttachmentPayload[];
  mode?: 'shared' | 'individual';
}

export interface BrevoSendResult {
  messageIds: string[];
  rawResponse: unknown;
}

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

export function normalizeMessageId(id: string | undefined | null): string | null {
  if (!id) return null;
  const clean = id.trim().replace(/^<+|>+$/g, '');
  return clean || null;
}

function mapRecipients(list?: EmailRecipient[]): Array<{ email: string; name?: string }> | undefined {
  if (!list || list.length === 0) return undefined;
  return list.map((r) => (r.name ? { email: r.address, name: r.name } : { email: r.address }));
}

export function buildBrevoPayloads(input: BrevoSendInput): Array<Record<string, unknown>> {
  const base: Record<string, unknown> = {
    sender: input.sender.name
      ? { name: input.sender.name, email: input.sender.email }
      : { email: input.sender.email },
    subject: input.subject || '(No subject)'
  };

  if (input.replyTo?.email) {
    base.replyTo = input.replyTo;
  }
  if (input.htmlContent) {
    base.htmlContent = input.htmlContent;
  }
  if (input.textContent) {
    base.textContent = input.textContent;
  }
  if (!base.htmlContent && !base.textContent) {
    base.textContent = ' ';
  }
  if (input.attachments && input.attachments.length > 0) {
    base.attachment = input.attachments.map((att) => ({
      name: att.name,
      content: att.content
    }));
  }
  if (input.headers && Object.keys(input.headers).length > 0) {
    base.headers = input.headers;
  }

  const hasCcOrBcc = Boolean((input.cc && input.cc.length > 0) || (input.bcc && input.bcc.length > 0));
  if (input.mode === 'individual' && input.to.length > 1 && !hasCcOrBcc) {
    const chunks: Array<Record<string, unknown>> = [];
    for (let i = 0; i < input.to.length; i += 1000) {
      const slice = input.to.slice(i, i + 1000);
      chunks.push({
        ...base,
        messageVersions: slice.map((recipient) => ({
          to: [recipient.name ? { email: recipient.address, name: recipient.name } : { email: recipient.address }]
        }))
      });
    }
    return chunks;
  }

  const single: Record<string, unknown> = {
    ...base,
    to: mapRecipients(input.to)
  };
  const cc = mapRecipients(input.cc);
  const bcc = mapRecipients(input.bcc);
  if (cc) single.cc = cc;
  if (bcc) single.bcc = bcc;
  return [single];
}

export async function dispatchBrevoEmail(
  apiKeys: string[],
  input: BrevoSendInput,
  fetcher: typeof fetch = fetch
): Promise<BrevoSendResult> {
  const keys = apiKeys.map((k) => k.trim()).filter(Boolean);
  if (keys.length === 0) {
    throw new HttpError(400, '尚未配置 Brevo API Key，请在管理控制台填写后发送外域邮件', 'BREVO_KEY_MISSING');
  }

  const payloads = buildBrevoPayloads(input);
  const allMessageIds: string[] = [];
  let lastRaw: unknown = null;

  for (const payload of payloads) {
    let sent = false;
    let lastErrorText = 'Brevo API request failed';

    for (const apiKey of keys) {
      const response = await fetcher(BREVO_ENDPOINT, {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'content-type': 'application/json',
          accept: 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const body = (await response.json().catch(() => ({}))) as {
        messageId?: string;
        messageIds?: string[];
        message?: string;
      };

      if (response.ok) {
        lastRaw = body;
        if (Array.isArray(body.messageIds)) {
          for (const id of body.messageIds) {
            const norm = normalizeMessageId(id);
            if (norm) allMessageIds.push(norm);
          }
        } else {
          const norm = normalizeMessageId(body.messageId);
          if (norm) allMessageIds.push(norm);
        }
        sent = true;
        break;
      }

      lastErrorText = body.message || `Brevo HTTP ${response.status}`;
      // Retry next configured API key on auth/quota/rate failures
      if (![401, 402, 429].includes(response.status)) {
        throw new HttpError(502, lastErrorText, 'BREVO_SEND_FAILED');
      }
    }

    if (!sent) {
      throw new HttpError(502, lastErrorText, 'BREVO_SEND_FAILED');
    }
  }

  return {
    messageIds: allMessageIds,
    rawResponse: lastRaw
  };
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 10) return '****';
  return `${trimmed.slice(0, 8)}****${trimmed.slice(-4)}`;
}

export async function checkBrevoApiKeys(
  apiKeys: string[],
  fetcher: typeof fetch = fetch
): Promise<BrevoKeyDiagnostic[]> {
  const keys = apiKeys.map((k) => k.trim()).filter(Boolean);
  if (keys.length === 0) return [];

  return Promise.all(
    keys.map(async (key): Promise<BrevoKeyDiagnostic> => {
      const maskedKey = maskApiKey(key);
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
      try {
        const response = await fetcher('https://api.brevo.com/v3/account', {
          method: 'GET',
          headers: {
            'api-key': key,
            accept: 'application/json'
          },
          ...(controller ? { signal: controller.signal } : {})
        });
        const body = (await response.json().catch(() => ({}))) as {
          email?: string;
          companyName?: string;
          message?: string;
          plan?: Array<{ type?: string; credits?: number }>;
        };
        if (!response.ok) {
          return {
            maskedKey,
            fullKey: key,
            valid: false,
            error: body.message || `HTTP ${response.status}`
          };
        }
        const primaryPlan = Array.isArray(body.plan) ? body.plan[0] : undefined;
        return {
          maskedKey,
          fullKey: key,
          valid: true,
          accountEmail: body.email,
          companyName: body.companyName,
          planType: primaryPlan?.type,
          creditsRemaining: typeof primaryPlan?.credits === 'number' ? primaryPlan.credits : null
        };
      } catch (err: any) {
        return {
          maskedKey,
          fullKey: key,
          valid: false,
          error: err?.name === 'AbortError' ? '请求超时 (4.5s)' : err?.message || 'Network error'
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    })
  );
}
