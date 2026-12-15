import PostalMime from 'postal-mime';
import type { Env } from './env.ts';
import { ensureSeeded } from './db/seed.ts';
import { createApp } from './routes/api.ts';
import { ingestInboundEmail, purgeExpiredTrash } from './services/message.ts';
import { getPublicConfig, getSettingsMap } from './services/settings-repo.ts';
import { clearVerifyRecords } from './services/turnstile.ts';
export { RelayRealtimeHub } from './lib/realtime-hub.ts';

const app = createApp();

export default {
  fetch: app.fetch,

  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    await ensureSeeded(env);
    const parser = new PostalMime();
    const parsed = await parser.parse(message.raw);

    const htmlBody = parsed.html || '';
    const textBody = parsed.text || '';
    const attachments = (parsed.attachments || []).map((att) => ({
      filename: att.filename || 'attachment',
      mimeType: att.mimeType || 'application/octet-stream',
      size: typeof att.content === 'string' ? att.content.length : att.content.byteLength,
      contentId: att.contentId,
      content: att.content
    }));
    const referencesHeader = Array.isArray(parsed.references)
      ? parsed.references.join(' ')
      : parsed.references || '';

    const result = await ingestInboundEmail(env, {
      toAddress: message.to,
      fromName: parsed.from?.name || '',
      fromAddress: parsed.from?.address || message.from,
      subject: parsed.subject || '(无主题)',
      textBody,
      htmlBody,
      messageId: parsed.messageId,
      inReplyTo: parsed.inReplyTo,
      referencesHeader,
      headers: {
        xSpamFlag: message.headers.get('x-spam-flag') || undefined,
        xSpamStatus: message.headers.get('x-spam-status') || undefined,
        authenticationResults: message.headers.get('authentication-results') || undefined
      },
      cc: (parsed.cc || [])
        .map((c) => ({ name: c.name || undefined, address: c.address || '' }))
        .filter((c) => Boolean(c.address)),
      attachments
    });

    if (!result.accepted) {
      const reason =
        result.reason === 'alias_muted'
          ? '550 5.2.1 Recipient alias is paused by owner'
          : result.reason === 'receive_disabled'
            ? '550 5.3.2 Inbound receiving disabled'
            : result.reason === 'sender_blocked'
              ? '550 5.7.1 Sender rejected by policy'
              : '550 5.1.1 Unknown recipient address';
      message.setReject(reason);
      return;
    }

    // Automatic email forwarding when enabled in system settings
    const settings = await getSettingsMap(env.DB);
    if (settings.forward_enabled === 'true') {
      try {
        let shouldForward = true;
        if (settings.forward_rule_mode === 'rule') {
          const ruleEmails = (JSON.parse(settings.forward_rule_emails_json || '[]') as string[]).map((e) =>
            String(e).trim().toLowerCase()
          );
          let ownerEmail = '';
          if (result.email.userId > 0) {
            const ownerRow = await env.DB.prepare('SELECT email FROM users WHERE id = ?')
              .bind(result.email.userId)
              .first<{ email: string }>();
            ownerEmail = (ownerRow?.email || '').toLowerCase();
          }
          const matchedAlias = result.email.aliasAddress.toLowerCase();
          const rawTo = message.to.trim().toLowerCase();
          shouldForward =
            ruleEmails.includes(ownerEmail) || ruleEmails.includes(matchedAlias) || ruleEmails.includes(rawTo);
        }

        const targets = shouldForward ? (JSON.parse(settings.forward_emails_json || '[]') as string[]) : [];
        if (Array.isArray(targets) && targets.length > 0) {
          await Promise.allSettled(
            targets
              .map((addr) => String(addr).trim())
              .filter(Boolean)
              .map((addr) => message.forward(addr))
          );
        }
      } catch {
        // ignore invalid forward settings JSON
      }
    }
  },

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    await ensureSeeded(env);
    const config = await getPublicConfig(env.DB, { hasR2Storage: Boolean(env.R2) });
    await purgeExpiredTrash(env, config.trashRetentionDays);
    if (new Date(controller.scheduledTime || Date.now()).getUTCHours() === 0) {
      await clearVerifyRecords(env.DB);
    }
  }
};
