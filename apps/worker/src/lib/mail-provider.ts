import { HttpError } from '../env.ts';
import { dispatchBrevoEmail, type BrevoSendInput, type BrevoSendResult } from './brevo.ts';

export type MailSendInput = BrevoSendInput;

export interface MailSendResult extends BrevoSendResult {
  provider: string;
}

export interface MailProvider {
  readonly name: string;
  isConfigured(): boolean;
  send(input: MailSendInput, fetcher?: typeof fetch): Promise<BrevoSendResult>;
  checkKey?(apiKey: string, fetcher?: typeof fetch): Promise<{ ok: boolean; status?: number; message?: string }>;
}

export class BrevoProvider implements MailProvider {
  readonly name = 'brevo';
  private readonly apiKeys: string[];

  constructor(apiKeys: string[]) {
    this.apiKeys = apiKeys.map((k) => k.trim()).filter(Boolean);
  }

  isConfigured(): boolean {
    return this.apiKeys.length > 0;
  }

  async send(input: MailSendInput, fetcher: typeof fetch = fetch): Promise<BrevoSendResult> {
    if (this.apiKeys.length === 0) {
      throw new HttpError(400, '尚未配置 Brevo API Key', 'BREVO_KEY_MISSING');
    }
    return dispatchBrevoEmail(this.apiKeys, input, fetcher);
  }
}

export class ResendProvider implements MailProvider {
  readonly name = 'resend';
  private readonly apiKeys: string[];

  constructor(apiKeys: string[]) {
    this.apiKeys = apiKeys.map((k) => k.trim()).filter(Boolean);
  }

  isConfigured(): boolean {
    return this.apiKeys.length > 0;
  }

  async send(input: MailSendInput, fetcher: typeof fetch = fetch): Promise<BrevoSendResult> {
    if (this.apiKeys.length === 0) {
      throw new HttpError(400, '尚未配置 Resend API Key', 'RESEND_KEY_MISSING');
    }

    const from = input.sender.name ? `${input.sender.name} <${input.sender.email}>` : input.sender.email;
    const payload: Record<string, unknown> = {
      from,
      to: input.to.map((r) => r.address),
      subject: input.subject || '(No subject)'
    };
    if (input.cc && input.cc.length > 0) payload.cc = input.cc.map((r) => r.address);
    if (input.bcc && input.bcc.length > 0) payload.bcc = input.bcc.map((r) => r.address);
    if (input.replyTo?.email) payload.reply_to = input.replyTo.email;
    if (input.htmlContent) payload.html = input.htmlContent;
    if (input.textContent) payload.text = input.textContent;
    if (!payload.html && !payload.text) payload.text = ' ';
    if (input.headers && Object.keys(input.headers).length > 0) payload.headers = input.headers;
    if (input.attachments && input.attachments.length > 0) {
      payload.attachments = input.attachments.map((att) => ({
        filename: att.name,
        content: att.content
      }));
    }

    let lastError = 'Resend API 请求失败';
    for (const key of this.apiKeys) {
      try {
        const res = await fetcher('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${key}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify(payload)
        });
        const data = (await res.json().catch(() => null)) as { id?: string; message?: string; name?: string } | null;
        if (!res.ok) {
          lastError = data?.message || data?.name || `Resend HTTP ${res.status}`;
          continue;
        }
        return {
          messageIds: data?.id ? [String(data.id)] : [],
          rawResponse: data
        };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }
    throw new HttpError(502, `Resend 发信失败：${lastError}`, 'RESEND_SEND_FAILED');
  }
}

export async function dispatchWithFailover(
  providers: MailProvider[],
  input: MailSendInput,
  fetcher: typeof fetch = fetch
): Promise<MailSendResult> {
  const configured = providers.filter((p) => p.isConfigured());
  if (configured.length === 0) {
    throw new HttpError(400, '尚未配置任何可用发信通道（Brevo / Resend）', 'MAIL_PROVIDER_MISSING');
  }

  let lastErr: unknown = null;
  for (const provider of configured) {
    try {
      const result = await provider.send(input, fetcher);
      return { ...result, provider: provider.name };
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr instanceof HttpError) throw lastErr;
  throw new HttpError(502, lastErr instanceof Error ? lastErr.message : '所有发信通道均失败', 'MAIL_SEND_FAILED');
}
