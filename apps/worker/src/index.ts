import PostalMime from 'postal-mime';
import type { Env } from './env.ts';
import { ensureSeeded } from './db/seed.ts';
import { chunk } from './lib/db-utils.ts';
import { purgeExpiredAliases } from './services/alias.ts';
import { createApp } from './routes/api.ts';
import { purgeOldAuditLogs } from './services/extras.ts';
import { ingestInboundEmail, purgeExpiredTrash } from './services/message.ts';
import { getConfiguredDomains, getSettingsMap } from './services/settings-repo.ts';
import { clearVerifyRecords } from './services/turnstile.ts';
export { RelayRealtimeHub } from './lib/realtime-hub.ts';

const MAX_INBOUND_RAW_BYTES = 25 * 1024 * 1024;
const utf8Enc = new TextEncoder();
const app = createApp();

export default {
  fetch: app.fetch,

  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    await ensureSeeded(env);
    if (typeof message.rawSize === 'number' && message.rawSize > MAX_INBOUND_RAW_BYTES) {
      message.setReject('552 5.3.4 Message size exceeds fixed maximum message size');
      return;
    }
    let parsed: Awaited<ReturnType<PostalMime['parse']>>;
    try {
      const parser = new PostalMime();
      parsed = await parser.parse(message.raw);
    } catch {
      message.setReject('Malformed MIME message');
      return;
    }

    const htmlBody = parsed.html || '';
    const textBody = parsed.text || '';
    const attachments = (parsed.attachments || []).slice(0, 20).map((att) => ({
      filename: att.filename || 'attachment',
      mimeType: att.mimeType || 'application/octet-stream',
      size: typeof att.content === 'string' ? utf8Enc.encode(att.content).byteLength : att.content.byteLength,
      contentId: att.contentId,
      content: att.content
    }));
    const referencesHeader = Array.isArray(parsed.references)
      ? parsed.references.join(' ')
      : parsed.references || '';

    const preloadedSettings = await getSettingsMap(env);
    const result = await ingestInboundEmail(
      env,
      {
        toAddress: message.to,
        envelopeFrom: message.from,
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
      },
      { preloadedSettings }
    );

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

    // Automatic email forwarding with loop protection when enabled in system settings
    try {
      const autoSubmitted = (message.headers.get('auto-submitted') || '').toLowerCase().trim();
      const precedence = (message.headers.get('precedence') || '').toLowerCase().trim();
      const hasXLoop = Boolean(message.headers.get('x-loop'));
      const isAutomatedLoop =
        Boolean(autoSubmitted && autoSubmitted !== 'no') ||
        ['bulk', 'junk', 'list', 'auto_reply'].includes(precedence) ||
        hasXLoop;

      const settings = preloadedSettings;
      if (settings.forward_enabled === 'true' && !result.email.isSpam && !result.email.deletedAt && !isAutomatedLoop) {
        let shouldForward = true;
        if (settings.forward_rule_mode === 'rule') {
          const ruleEmails = (JSON.parse(settings.forward_rule_emails_json || '[]') as string[])
            .map((e) => String(e).trim().toLowerCase())
            .filter(Boolean);
          let ownerEmail = '';
          if (result.email.userId > 0) {
            const ownerRow = await env.DB.prepare('SELECT email FROM users WHERE id = ?')
              .bind(result.email.userId)
              .first<{ email: string }>();
            ownerEmail = (ownerRow?.email || '').toLowerCase();
          }
          const matchedAlias = result.email.aliasAddress.toLowerCase();
          const rawTo = message.to.trim().toLowerCase();
          const atIdx = rawTo.lastIndexOf('@');
          const plusIdx = atIdx > 0 ? rawTo.slice(0, atIdx).indexOf('+') : -1;
          const normalizedRawTo = plusIdx > 0 ? `${rawTo.slice(0, plusIdx)}${rawTo.slice(atIdx)}` : rawTo;
          shouldForward =
            (Boolean(ownerEmail) && ruleEmails.includes(ownerEmail)) ||
            (Boolean(matchedAlias) && ruleEmails.includes(matchedAlias)) ||
            (Boolean(rawTo) && ruleEmails.includes(rawTo)) ||
            (Boolean(normalizedRawTo) && ruleEmails.includes(normalizedRawTo));
        }

        const targets = shouldForward ? (JSON.parse(settings.forward_emails_json || '[]') as string[]) : [];
        if (Array.isArray(targets) && targets.length > 0) {
          const recipientLower = message.to.trim().toLowerCase();
          const localDomains = await getConfiguredDomains(env.DB);
          const candidateTargets = Array.from(
            new Set(
              targets
                .map((addr) => String(addr).trim())
                .filter((addr) => {
                  const lower = addr.toLowerCase();
                  if (!lower || !lower.includes('@') || lower === recipientLower) return false;
                  const domain = lower.split('@')[1] || '';
                  // Prevent catch-all forwarding loops back into our own configured domains
                  if (localDomains.includes(domain)) return false;
                  return true;
                })
            )
          );
          const lookupSet = new Set<string>();
          for (const addr of candidateTargets) {
            const lower = addr.toLowerCase();
            lookupSet.add(lower);
            const at = lower.indexOf('@');
            const local = at > 0 ? lower.slice(0, at) : lower;
            const dom = at > 0 ? lower.slice(at + 1) : '';
            const plus = local.indexOf('+');
            if (plus > 0 && dom) lookupSet.add(`${local.slice(0, plus)}@${dom}`);
          }
          const existingLocal = new Set<string>();
          for (const part of chunk(Array.from(lookupSet), 80)) {
            const placeholders = part.map(() => '?').join(',');
            const { results } = await env.DB.prepare(
              `SELECT LOWER(address) AS addr FROM aliases WHERE LOWER(address) IN (${placeholders})`
            )
              .bind(...part)
              .all<{ addr: string }>();
            for (const r of results) existingLocal.add(r.addr);
          }
          const safeTargets = candidateTargets.filter((addr) => {
            const lower = addr.toLowerCase();
            if (existingLocal.has(lower)) return false;
            const at = lower.indexOf('@');
            const local = at > 0 ? lower.slice(0, at) : lower;
            const dom = at > 0 ? lower.slice(at + 1) : '';
            const plus = local.indexOf('+');
            if (plus > 0 && dom && existingLocal.has(`${local.slice(0, plus)}@${dom}`)) return false;
            return true;
          });
          if (safeTargets.length > 0) {
            const results = await Promise.allSettled(safeTargets.map((addr) => message.forward(addr)));
            results.forEach((res, idx) => {
              if (res.status === 'rejected') {
                console.warn('[inbound-forward] failed', {
                  target: safeTargets[idx],
                  to: message.to,
                  error: res.reason instanceof Error ? res.reason.message : String(res.reason)
                });
              }
            });
          }
        }
      }
    } catch (err) {
      console.warn('[inbound-forward] invalid settings or unexpected error', {
        to: message.to,
        error: err instanceof Error ? err.message : String(err)
      });
    }
  },

  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await ensureSeeded(env);
    const retentionRows = await env.DB.prepare(
      "SELECT key, value FROM system_settings WHERE key IN ('trash_retention_days', 'audit_log_retention_days')"
    ).all<{ key: string; value: string }>();
    const retentionMap = Object.fromEntries(retentionRows.results.map((r) => [r.key, r.value]));
    const parseDays = (raw: string | undefined, fallback: number) => {
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? Math.min(365, Math.max(1, Math.trunc(parsed))) : fallback;
    };
    const trashRetentionDays = parseDays(retentionMap.trash_retention_days, 30);
    const auditLogRetentionDays = parseDays(retentionMap.audit_log_retention_days, 7);
    const tasks: Array<[string, () => Promise<unknown>]> = [
      ['purgeExpiredAliases', () => purgeExpiredAliases(env.DB)],
      [
        'purgeExpiredTrash',
        async () => {
          let totalPurged = 0;
          for (let i = 0; i < 8; i += 1) {
            const deleted = await purgeExpiredTrash(env, trashRetentionDays);
            totalPurged += deleted;
            if (deleted < 160) break;
          }
          return totalPurged;
        }
      ],
      ['purgeOldAuditLogs', () => purgeOldAuditLogs(env.DB, auditLogRetentionDays)],
      ['clearVerifyRecords', () => clearVerifyRecords(env.DB)],
      [
        'purgeExpiredResetTokens',
        () =>
          env.DB.prepare('DELETE FROM password_reset_tokens WHERE used_at IS NOT NULL OR expires_at <= ?')
            .bind(new Date().toISOString())
            .run()
      ]
    ];
    for (const [name, fn] of tasks) {
      try {
        await fn();
      } catch (err) {
        console.error(`[scheduled] ${name} failed`, err instanceof Error ? err.message : String(err));
      }
    }
  }
};
