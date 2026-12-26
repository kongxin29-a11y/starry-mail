import type { EmailRecord } from '@starry-mail/shared';
import type { Env } from '../env.ts';
import { getSettingsMap } from './settings-repo.ts';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function dispatchExternalInboundNotifications(
  env: Env,
  email: EmailRecord,
  fetcher: typeof fetch = fetch
): Promise<void> {
  const settings = await getSettingsMap(env.DB);

  // 1. Telegram Bot Notification
  if (settings.tg_bot_enabled === 'true') {
    const token = (settings.tg_bot_token || '').trim();
    const chatId = (settings.tg_chat_id || '').trim();
    if (token && chatId) {
      const otpLine = email.otpCode ? `\n🔑 <b>验证码</b>：<code>${escapeHtml(email.otpCode)}</code>` : '';
      const fromText = email.fromName
        ? `${escapeHtml(email.fromName)} &lt;${escapeHtml(email.fromAddress)}&gt;`
        : escapeHtml(email.fromAddress);
      const messageText =
        `📬 <b>新邮件通知 · ${escapeHtml(email.aliasAddress)}</b>\n` +
        `👤 <b>发件人</b>：${fromText}\n` +
        `📌 <b>主题</b>：${escapeHtml(email.subject || '(无主题)')}` +
        otpLine +
        (email.snippet ? `\n\n${escapeHtml(email.snippet.slice(0, 240))}` : '');

      try {
        await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: messageText,
            parse_mode: 'HTML',
            disable_web_page_preview: true
          })
        });
      } catch {
        // Non-fatal external notification failure
      }
    }
  }

  // 2. Custom Webhook Push
  if (settings.custom_webhook_enabled === 'true') {
    const url = (settings.custom_webhook_url || '').trim();
    if (url && /^https?:\/\//i.test(url)) {
      const secret = (settings.custom_webhook_secret || '').trim();
      const headers: Record<string, string> = {
        'content-type': 'application/json'
      };
      if (secret) {
        headers['x-relay-webhook-secret'] = secret;
      }

      try {
        await fetcher(url, {
          method: 'POST',
          headers,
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
      } catch {
        // Non-fatal webhook push failure
      }
    }
  }
}
