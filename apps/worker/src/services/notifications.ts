import type { EmailRecord } from '@starry-mail/shared';
import type { Env } from '../env.ts';
import { isSafeExternalHttpsUrl } from '../lib/net.ts';
import { getSettingsMap } from './settings-repo.ts';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const TG_TOKEN_RE = /^\d+:[A-Za-z0-9_-]{20,}$/;

export async function dispatchExternalInboundNotifications(
  env: Env,
  email: EmailRecord,
  fetcher: typeof fetch = fetch
): Promise<void> {
  const settings = await getSettingsMap(env);

  // 1. Telegram Bot Notification
  if (settings.tg_bot_enabled === 'true') {
    const token = (settings.tg_bot_token || '').trim();
    const chatId = (settings.tg_chat_id || '').trim();
    if (token && chatId && TG_TOKEN_RE.test(token)) {
      const safeAlias = escapeHtml((email.aliasAddress || '').slice(0, 128));
      const safeOtp = email.otpCode ? escapeHtml(email.otpCode.slice(0, 32)) : '';
      const otpLine = safeOtp ? `\n🔑 <b>验证码</b>：<code>${safeOtp}</code>` : '';
      const safeFromName = email.fromName ? escapeHtml(email.fromName.slice(0, 120)) : '';
      const safeFromAddr = escapeHtml((email.fromAddress || '').slice(0, 128));
      const fromText = safeFromName ? `${safeFromName} &lt;${safeFromAddr}&gt;` : safeFromAddr;
      const safeRawMessage =
        `📬 <b>新邮件通知 · ${safeAlias}</b>\n` +
        `👤 <b>发件人</b>：${fromText}\n` +
        `📌 <b>主题</b>：${escapeHtml((email.subject || '(无主题)').slice(0, 180))}` +
        otpLine +
        (email.snippet ? `\n\n${escapeHtml(email.snippet.slice(0, 160))}` : '');
      const messageText = safeRawMessage;

      try {
        const res = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: AbortSignal.timeout(5_000),
          body: JSON.stringify({
            chat_id: chatId,
            text: messageText,
            parse_mode: 'HTML',
            disable_web_page_preview: true
          })
        });
        if (!res.ok) {
          console.warn('[notifications] telegram send failed', { status: res.status });
        }
        await res.body?.cancel().catch(() => {});
      } catch (err) {
        console.warn('[notifications] telegram request error', {
          error: err instanceof Error ? err.name : 'unknown'
        });
      }
    }
  }

  // 2. Custom Webhook Push
  if (settings.custom_webhook_enabled === 'true') {
    const url = (settings.custom_webhook_url || '').trim();
    if (url && isSafeExternalHttpsUrl(url)) {
      const secret = (settings.custom_webhook_secret || '').trim();
      const headers: Record<string, string> = {
        'content-type': 'application/json'
      };
      if (secret) {
        headers['x-starrymail-webhook-secret'] = secret;
        headers['x-relay-webhook-secret'] = secret;
      }

      try {
        const res = await fetcher(url, {
          method: 'POST',
          headers,
          redirect: 'manual',
          signal: AbortSignal.timeout(5_000),
          body: JSON.stringify({
            event: 'email.received',
            email: {
              id: email.id,
              userId: email.userId,
              aliasAddress: email.aliasAddress,
              fromName: email.fromName,
              fromAddress: email.fromAddress,
              subject: email.subject,
              otpCode: email.otpCode,
              snippet: email.snippet,
              createdAt: email.createdAt
            }
          })
        });
        if (!res.ok) {
          console.warn('[notifications] webhook push failed', { status: res.status });
        }
        await res.body?.cancel().catch(() => {});
      } catch (err) {
        console.warn('[notifications] webhook request error', {
          error: err instanceof Error ? err.name : 'unknown'
        });
      }
    }
  }
}
