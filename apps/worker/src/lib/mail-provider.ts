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

    const sanitizeDisplayName = (name?: string) =>
      (name || '').replace(/[\r\n<>",;:\\]+/g, ' ').trim();
    const formatAddress = (name: string | undefined, email: string) => {
      const cleanName = sanitizeDisplayName(name);
      return cleanName ? `${cleanName} <${email}>` : email;
    };
    const from = formatAddress(input.sender.name, input.sender.email);
    const basePayload: Record<string, unknown> = {
      from,
      subject: input.subject.replace(/[\r\n]+/g, ' ').trim() || '(No subject)'
    };
    if (input.replyTo?.email) basePayload.reply_to = formatAddress(input.replyTo.name, input.replyTo.email);
    if (input.htmlContent) basePayload.html = input.htmlContent;
    if (input.textContent) basePayload.text = input.textContent;
    if (!basePayload.html && !basePayload.text) basePayload.text = ' ';
    if (input.headers && Object.keys(input.headers).length > 0) basePayload.headers = input.headers;
    if (input.attachments && input.attachments.length > 0) {
      basePayload.attachments = input.attachments.map((att) => ({
        filename: att.name,
        content: att.content
      }));
    }

    const sendSingleRequest = async (key: string, payload: Record<string, unknown>, idempotencyKey?: string) => {
      const reqHeaders: Record<string, string> = {
        authorization: `Bearer ${key}`,
        'content-type': 'application/json'
      };
      if (idempotencyKey) reqHeaders['Idempotency-Key'] = idempotencyKey;
      const res = await fetcher('https://api.resend.com/emails', {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12_000)
      });
      const data = (await res.json().catch(() => null)) as { id?: string; message?: string; name?: string } | null;
      return { res, data };
    };

    const hasCcOrBcc = Boolean((input.cc && input.cc.length > 0) || (input.bcc && input.bcc.length > 0));
    if (input.mode === 'individual' && input.to.length > 1) {
      if (hasCcOrBcc) {
        throw new HttpError(400, '独立单发模式不支持同时填写抄送或密送', 'INDIVIDUAL_WITH_CC_BCC');
      }
      // Respect privacy: send separate emails so recipients never see each other's addresses
      const messageIds: string[] = [];
      let anyAccepted = false;
      let rawResponse: unknown = null;
      for (const recipient of input.to) {
        let sentThis = false;
        let lastError = 'Resend API 请求失败';
        let lastStatus = 502;
        const singlePayload: Record<string, unknown> = {
          ...basePayload,
          to: [formatAddress(recipient.name, recipient.address)]
        };
        const idemKey = crypto.randomUUID();
        for (const key of this.apiKeys) {
          try {
            const { res, data } = await sendSingleRequest(key, singlePayload, idemKey);
            if (!res.ok) {
              lastError = data?.message || data?.name || `Resend HTTP ${res.status}`;
              if ([401, 402, 403, 429].includes(res.status)) {
                lastStatus = 502;
                continue;
              }
              if (res.status >= 400 && res.status < 500 && res.status !== 408) {
                lastStatus = res.status;
                break;
              }
              throw new HttpError(
                504,
                `Resend 上游状态不确定（${lastError}）`,
                anyAccepted ? 'RESEND_PARTIAL_SEND_FAILED' : 'RESEND_SEND_UNCERTAIN'
              );
            }
            anyAccepted = true;
            if (data?.id) messageIds.push(String(data.id));
            rawResponse = data;
            sentThis = true;
            break;
          } catch (err) {
            if (err instanceof HttpError) throw err;
            const msg = err instanceof Error ? err.message : String(err);
            throw new HttpError(
              504,
              `Resend 请求超时或网络异常（投递结果不确定）：${msg}`,
              anyAccepted ? 'RESEND_PARTIAL_SEND_FAILED' : 'RESEND_SEND_UNCERTAIN'
            );
          }
        }
        if (!sentThis) {
          const code = anyAccepted ? 'RESEND_PARTIAL_SEND_FAILED' : 'RESEND_SEND_FAILED';
          throw new HttpError(lastStatus === 400 || lastStatus === 422 ? lastStatus : 502, `Resend 发信失败：${lastError}`, code);
        }
      }
      return { messageIds, rawResponse };
    }

    const payload: Record<string, unknown> = {
      ...basePayload,
      to: input.to.map((r) => formatAddress(r.name, r.address))
    };
    if (input.cc && input.cc.length > 0) payload.cc = input.cc.map((r) => formatAddress(r.name, r.address));
    if (input.bcc && input.bcc.length > 0) payload.bcc = input.bcc.map((r) => formatAddress(r.name, r.address));

    let lastError = 'Resend API 请求失败';
    let lastStatus = 502;
    const idemKey = crypto.randomUUID();
    for (const key of this.apiKeys) {
      try {
        const { res, data } = await sendSingleRequest(key, payload, idemKey);
        if (!res.ok) {
          lastError = data?.message || data?.name || `Resend HTTP ${res.status}`;
          if ([401, 402, 403, 429].includes(res.status)) {
            lastStatus = 502;
            continue;
          }
          if (res.status >= 400 && res.status < 500 && res.status !== 408) {
            lastStatus = res.status;
            break;
          }
          throw new HttpError(504, `Resend 上游状态不确定（${lastError}）`, 'RESEND_SEND_UNCERTAIN');
        }
        return {
          messageIds: data?.id ? [String(data.id)] : [],
          rawResponse: data
        };
      } catch (err) {
        if (err instanceof HttpError) throw err;
        const msg = err instanceof Error ? err.message : String(err);
        throw new HttpError(504, `Resend 请求超时或网络异常（投递结果不确定）：${msg}`, 'RESEND_SEND_UNCERTAIN');
      }
    }
    throw new HttpError(
      lastStatus === 400 || lastStatus === 422 ? lastStatus : 502,
      `Resend 发信失败：${lastError}`,
      'RESEND_SEND_FAILED'
    );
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
      // Only fail over on confirmed unaccepted rejections (auth/quota/rate), never on uncertain timeouts/504
      if (err instanceof HttpError) {
        if (
          err.code.includes('PARTIAL') ||
          err.code.includes('UNCERTAIN') ||
          err.status === 400 ||
          err.status === 408 ||
          err.status === 422 ||
          err.status >= 504
        ) {
          throw err;
        }
      }
    }
  }
  if (lastErr instanceof HttpError) throw lastErr;
  throw new HttpError(502, lastErr instanceof Error ? lastErr.message : '所有发信通道均失败', 'MAIL_SEND_FAILED');
}
