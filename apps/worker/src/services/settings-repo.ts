import type { PermissionKey, RoleGroup, SendQuotaMode, SystemConfigPublic, VerifyPolicyMode } from '@starry-mail/shared';
import { getSettingsKekCandidates, type Env } from '../env.ts';
import { maskApiKey } from '../lib/brevo.ts';
import { decryptSettingValue } from '../lib/crypto.ts';

export const ENCRYPTED_SETTING_KEYS = new Set([
  'brevo_api_keys_json',
  'resend_api_key',
  'turnstile_secret_key',
  'tg_bot_token',
  'custom_webhook_secret'
]);

function unwrapDbAndKek(dbOrEnv: D1Database | Env): { db: D1Database; kekCandidates: string[] } {
  if ('DB' in dbOrEnv) {
    return { db: dbOrEnv.DB, kekCandidates: getSettingsKekCandidates(dbOrEnv) };
  }
  return { db: dbOrEnv, kekCandidates: [] };
}

function normalizeVerifyMode(raw: string | undefined, fallbackOpen?: boolean): VerifyPolicyMode {
  if (raw === 'open' || raw === 'close' || raw === 'rule') return raw;
  return fallbackOpen ? 'open' : 'close';
}

export async function getSettingsMap(dbOrEnv: D1Database | Env): Promise<Record<string, string>> {
  const { db, kekCandidates } = unwrapDbAndKek(dbOrEnv);
  const { results } = await db.prepare('SELECT key, value FROM system_settings').all<{ key: string; value: string }>();
  const map: Record<string, string> = {};
  for (const row of results) {
    if (ENCRYPTED_SETTING_KEYS.has(row.key) && kekCandidates.length > 0) {
      map[row.key] = await decryptSettingValue(row.value, kekCandidates, row.key);
    } else {
      map[row.key] = row.value;
    }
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

export async function getConfiguredDomains(dbOrEnv: D1Database | Env): Promise<string[]> {
  const { db } = unwrapDbAndKek(dbOrEnv);
  const row = await db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .bind('domains_json')
    .first<{ value: string }>();
  const clean = parseJsonStringArray(row?.value).map((d) => d.toLowerCase());
  return clean.length > 0 ? Array.from(new Set(clean)) : ['example.com'];
}

export async function getReservedPrefixes(dbOrEnv: D1Database | Env): Promise<string[]> {
  const { db } = unwrapDbAndKek(dbOrEnv);
  const row = await db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .bind('reserved_prefixes_json')
    .first<{ value: string }>();
  return parseJsonStringArray(row?.value, ['admin', 'root', 'postmaster', 'abuse', 'support']).map((p) =>
    p.toLowerCase()
  );
}

export async function getBrevoApiKeys(dbOrEnv: D1Database | Env): Promise<string[]> {
  const { db, kekCandidates } = unwrapDbAndKek(dbOrEnv);
  const row = await db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .bind('brevo_api_keys_json')
    .first<{ value: string }>();
  if (!row?.value) return [];
  const raw = kekCandidates.length > 0
    ? await decryptSettingValue(row.value, kekCandidates, 'brevo_api_keys_json')
    : row.value;
  return parseJsonStringArray(raw);
}

const VALID_DEFAULT_LANGS = new Set(['zh', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es']);
function normalizeDefaultLang(raw: string | undefined): SystemConfigPublic['defaultLang'] {
  return raw && VALID_DEFAULT_LANGS.has(raw) ? (raw as SystemConfigPublic['defaultLang']) : 'zh';
}

export async function getPublicConfig(
  dbOrEnv: D1Database | Env,
  options?: { hasR2Storage?: boolean; clientIp?: string }
): Promise<SystemConfigPublic> {
  const { db } = unwrapDbAndKek(dbOrEnv);
  const map = await getSettingsMap(dbOrEnv);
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
    defaultLang: normalizeDefaultLang(map.default_lang),
    noticeEnabled: map.notice_enabled === 'true',
    noticeSpeed: Math.max(4, Math.min(60, Number(map.notice_speed || 18) || 18)),
    noticeTitle: map.notice_title ?? '欢迎使用 StarryMail',
    noticeContent:
      map.notice_content ??
      '本项目仅供学习交流，禁止用于违法业务\n请遵守当地法规，作者不承担任何法律责任',
    domains,
    hasBrevoApiKey: keys.length > 0,
    brevoKeysMasked: keys.map(maskApiKey),
    brevoKeyCount: keys.length,
    hasResendApiKey: Boolean((map.resend_api_key || '').trim()),
    resendKeyMasked: (map.resend_api_key || '').trim() ? maskApiKey((map.resend_api_key || '').trim()) : '',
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

const BOOTSTRAP_SETTING_KEYS = [
  'site_name',
  'allow_register',
  'require_invite_code',
  'allow_mint_alias',
  'min_email_prefix',
  'send_enabled',
  'auto_translate',
  'default_theme',
  'default_lang',
  'notice_enabled',
  'notice_speed',
  'notice_title',
  'notice_content',
  'domains_json',
  'register_verify',
  'login_verify',
  'add_verify',
  'register_verify_count',
  'login_verify_count',
  'add_verify_count',
  'turnstile_enabled',
  'turnstile_site_key'
] as const;

/**
 * Minimal allowlisted subset returned by GET /api/bootstrap.
 * Queries only non-secret public keys directly so unauthenticated bootstrap never decrypts admin secrets.
 */
export async function getBootstrapConfig(
  dbOrEnv: D1Database | Env,
  options?: { clientIp?: string; hasR2Storage?: boolean }
): Promise<SystemConfigPublic> {
  const { db } = unwrapDbAndKek(dbOrEnv);
  const placeholders = BOOTSTRAP_SETTING_KEYS.map(() => '?').join(',');
  const { results } = await db
    .prepare(`SELECT key, value FROM system_settings WHERE key IN (${placeholders})`)
    .bind(...BOOTSTRAP_SETTING_KEYS)
    .all<{ key: string; value: string }>();
  const map: Record<string, string> = {};
  for (const row of results) {
    map[row.key] = row.value;
  }

  const parsedDomains = parseJsonStringArray(map.domains_json).map((d) => d.toLowerCase());
  const domains = parsedDomains.length > 0 ? Array.from(new Set(parsedDomains)) : ['example.com'];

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
    const { results: verifyRows } = await db
      .prepare('SELECT type, count FROM verify_records WHERE ip = ?')
      .bind(options.clientIp)
      .all<{ type: string; count: number }>();
    const countsByType = new Map(verifyRows.map((r) => [r.type, Number(r.count || 0)]));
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
    reservedPrefixes: [],
    globalBanSenders: [],
    receiveEnabled: true,
    sendEnabled: map.send_enabled !== 'false',
    otpAutoExtract: true,
    workersAiOtpEnabled: false,
    autoTranslate: map.auto_translate === 'true',
    defaultTheme: map.default_theme === 'dark' ? 'dark' : 'light',
    defaultLang: normalizeDefaultLang(map.default_lang),
    noticeEnabled: map.notice_enabled === 'true',
    noticeSpeed: Math.max(4, Math.min(60, Number(map.notice_speed || 18) || 18)),
    noticeTitle: map.notice_title ?? '欢迎使用 StarryMail',
    noticeContent:
      map.notice_content ??
      '本项目仅供学习交流，禁止用于违法业务\n请遵守当地法规，作者不承担任何法律责任',
    domains,
    hasBrevoApiKey: false,
    brevoKeysMasked: [],
    brevoKeyCount: 0,
    hasResendApiKey: false,
    resendKeyMasked: '',
    webhookPath: '',
    trashRetentionDays: 30,
    auditLogRetentionDays: 7,
    allowCatchAll: false,
    internalDirectSend: true,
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
    hasTurnstileSecret: false,
    tgBotEnabled: false,
    tgChatId: '',
    hasTgBotToken: false,
    forwardEnabled: false,
    forwardEmails: [],
    forwardRuleMode: 'all',
    forwardRuleEmails: [],
    customWebhookEnabled: false,
    customWebhookUrl: '',
    hasCustomWebhookSecret: false,
    hasR2Storage: false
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
