import type { PermissionKey, RoleGroup, SendQuotaMode, SystemConfigPublic, VerifyPolicyMode } from '@starry-mail/shared';
import { maskApiKey } from '../lib/brevo.ts';

function normalizeVerifyMode(raw: string | undefined, fallbackOpen?: boolean): VerifyPolicyMode {
  if (raw === 'open' || raw === 'close' || raw === 'rule') return raw;
  return fallbackOpen ? 'open' : 'close';
}

export async function getSettingsMap(db: D1Database): Promise<Record<string, string>> {
  const { results } = await db.prepare('SELECT key, value FROM system_settings').all<{ key: string; value: string }>();
  const map: Record<string, string> = {};
  for (const row of results) {
    map[row.key] = row.value;
  }
  return map;
}

function parseJsonStringArray(raw: string | undefined, fallback: string[] = []): string[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    return Array.from(new Set(parsed.map((item) => String(item).trim()).filter(Boolean)));
  } catch {
    return fallback;
  }
}

export async function getConfiguredDomains(db: D1Database): Promise<string[]> {
  const row = await db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .bind('domains_json')
    .first<{ value: string }>();
  const clean = parseJsonStringArray(row?.value).map((d) => d.toLowerCase());
  return clean.length > 0 ? Array.from(new Set(clean)) : ['example.com'];
}

export async function getReservedPrefixes(db: D1Database): Promise<string[]> {
  const row = await db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .bind('reserved_prefixes_json')
    .first<{ value: string }>();
  return parseJsonStringArray(row?.value, ['admin', 'root', 'postmaster', 'abuse', 'support']).map((p) =>
    p.toLowerCase()
  );
}

export async function getBrevoApiKeys(db: D1Database): Promise<string[]> {
  const row = await db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .bind('brevo_api_keys_json')
    .first<{ value: string }>();
  return parseJsonStringArray(row?.value);
}

export async function getPublicConfig(
  db: D1Database,
  options?: { hasR2Storage?: boolean; clientIp?: string }
): Promise<SystemConfigPublic> {
  const map = await getSettingsMap(db);
  const parsedDomains = parseJsonStringArray(map.domains_json).map((d) => d.toLowerCase());
  const domains = parsedDomains.length > 0 ? Array.from(new Set(parsedDomains)) : ['example.com'];
  const keys = parseJsonStringArray(map.brevo_api_keys_json);
  const reservedPrefixes = parseJsonStringArray(
    map.reserved_prefixes_json,
    ['admin', 'root', 'postmaster', 'abuse', 'support']
  ).map((p) => p.toLowerCase());
  const globalBanSenders = parseJsonStringArray(map.global_ban_senders_json).map((b) => b.toLowerCase());
  const forwardEmails = parseJsonStringArray(map.forward_emails_json).map((e) => e.toLowerCase());
  const forwardRuleEmails = parseJsonStringArray(map.forward_rule_emails_json).map((e) => e.toLowerCase());

  const legacyOpen = map.turnstile_enabled === 'true';
  const registerVerify = normalizeVerifyMode(map.register_verify, legacyOpen);
  const loginVerify = normalizeVerifyMode(map.login_verify, legacyOpen);
  const addVerify = normalizeVerifyMode(map.add_verify);

  const registerVerifyCount = Math.max(1, Number.parseInt(map.register_verify_count || '1', 10) || 1);
  const loginVerifyCount = Math.max(1, Number.parseInt(map.login_verify_count || '1', 10) || 1);
  const addVerifyCount = Math.max(1, Number.parseInt(map.add_verify_count || '1', 10) || 1);

  let regVerifyOpen = registerVerify === 'open';
  let loginVerifyOpen = loginVerify === 'open';
  let addVerifyOpen = addVerify === 'open';

  if (options?.clientIp && (registerVerify === 'rule' || loginVerify === 'rule' || addVerify === 'rule')) {
    const { results } = await db
      .prepare('SELECT type, count FROM verify_records WHERE ip = ?')
      .bind(options.clientIp)
      .all<{ type: string; count: number }>();
    const countsByType = new Map(results.map((r) => [r.type, Number(r.count || 0)]));
    if (registerVerify === 'rule') {
      regVerifyOpen = (countsByType.get('reg') || 0) >= registerVerifyCount;
    }
    if (loginVerify === 'rule') {
      loginVerifyOpen = (countsByType.get('login') || 0) >= loginVerifyCount;
    }
    if (addVerify === 'rule') {
      addVerifyOpen = (countsByType.get('add') || 0) >= addVerifyCount;
    }
  }

  return {
    siteName: map.site_name || 'StarryMail',
    allowRegister: map.allow_register !== 'false',
    requireInviteCode: map.require_invite_code === 'true',
    allowMintAlias: map.allow_mint_alias !== 'false',
    minEmailPrefix: Math.max(1, Math.min(32, Number.parseInt(map.min_email_prefix || '1', 10) || 1)),
    reservedPrefixes,
    globalBanSenders,
    receiveEnabled: map.receive_enabled !== 'false',
    sendEnabled: map.send_enabled !== 'false',
    otpAutoExtract: map.otp_auto_extract !== 'false',
    workersAiOtpEnabled: map.workers_ai_otp_enabled === 'true',
    autoTranslate: map.auto_translate !== 'false',
    defaultTheme: map.default_theme === 'dark' ? 'dark' : 'light',
    noticeEnabled: map.notice_enabled === 'true',
    noticeSpeed: Math.max(4, Math.min(60, Number(map.notice_speed || 18) || 18)),
    noticeTitle: map.notice_title || '欢迎使用 StarryMail',
    noticeContent:
      map.notice_content ||
      '本项目仅供学习交流，禁止用于违法业务\n请遵守当地法规，作者不承担任何法律责任',
    domains,
    hasBrevoApiKey: keys.length > 0,
    brevoKeysMasked: keys.map(maskApiKey),
    brevoKeyCount: keys.length,
    hasResendApiKey: Boolean((map.resend_api_key || '').trim()),
    resendKeyMasked: (map.resend_api_key || '').trim() ? maskApiKey((map.resend_api_key || '').trim()) : '',
    s3Enabled: map.s3_enabled === 'true',
    s3Endpoint: map.s3_endpoint || '',
    s3Region: map.s3_region || 'auto',
    s3Bucket: map.s3_bucket || '',
    s3AccessKeyId: map.s3_access_key_id || '',
    s3HasSecret: Boolean((map.s3_secret_access_key || '').trim()),
    s3SecretMasked: (map.s3_secret_access_key || '').trim() ? maskApiKey((map.s3_secret_access_key || '').trim()) : '',
    webhookPath: '/api/webhooks/brevo',
    trashRetentionDays: Math.max(1, Number.parseInt(map.trash_retention_days || '30', 10) || 30),
    auditLogRetentionDays: Math.max(1, Number.parseInt(map.audit_log_retention_days || '7', 10) || 7),
    allowCatchAll: map.allow_catch_all === 'true',
    internalDirectSend: map.internal_direct_send !== 'false',
    registerVerify,
    loginVerify,
    addVerify,
    registerVerifyCount,
    loginVerifyCount,
    addVerifyCount,
    regVerifyOpen,
    loginVerifyOpen,
    addVerifyOpen,
    turnstileSiteKey: map.turnstile_site_key || '',
    hasTurnstileSecret: Boolean((map.turnstile_secret_key || '').trim()),
    tgBotEnabled: map.tg_bot_enabled === 'true',
    tgChatId: map.tg_chat_id || '',
    hasTgBotToken: Boolean((map.tg_bot_token || '').trim()),
    forwardEnabled: map.forward_enabled === 'true',
    forwardEmails,
    forwardRuleMode: map.forward_rule_mode === 'rule' ? 'rule' : 'all',
    forwardRuleEmails,
    customWebhookEnabled: map.custom_webhook_enabled === 'true',
    customWebhookUrl: map.custom_webhook_url || '',
    hasCustomWebhookSecret: Boolean((map.custom_webhook_secret || '').trim()),
    hasR2Storage: Boolean(options?.hasR2Storage)
  };
}

export interface RoleGroupRow {
  id: number;
  name: string;
  description: string;
  is_default: number;
  is_system: number;
  permissions_json: string;
  max_aliases: number;
  send_mode: SendQuotaMode;
  send_limit: number;
  avail_domains_json: string;
  ban_patterns_json: string;
  sort_order: number;
  created_at: string;
}

export function mapRoleGroupRow(row: RoleGroupRow): RoleGroup {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isDefault: row.is_default === 1,
    isSystem: row.is_system === 1,
    permissions: parseJsonStringArray(row.permissions_json) as PermissionKey[],
    maxAliases: Number(row.max_aliases || 0),
    sendMode: row.send_mode || 'unlimited',
    sendLimit: Number(row.send_limit || 0),
    availDomains: parseJsonStringArray(row.avail_domains_json).map((d) => d.toLowerCase()),
    banPatterns: parseJsonStringArray(row.ban_patterns_json).map((b) => b.toLowerCase()),
    sortOrder: Number(row.sort_order || 10),
    createdAt: row.created_at
  };
}
