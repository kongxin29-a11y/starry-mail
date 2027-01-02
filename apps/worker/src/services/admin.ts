import { isValidLocalPart } from '@starry-mail/shared';
import type { Env } from '../env.ts';
import { chunk } from '../lib/db-utils.ts';
import { purgeEmailsByIds } from './message.ts';
import type {
  AdminAnalyticsSummary,
  AdminDirectoryAlias,
  AdminDirectoryUser,
  AdminUserItem,
  AliasItem,
  BrevoKeyDiagnostic,
  InviteCodeItem,
  InviteUsageItem,
  SystemConfigPublic
} from '@starry-mail/shared';
import { getSettingsKekCandidates, HttpError } from '../env.ts';
import { checkBrevoApiKeys, dispatchBrevoEmail } from '../lib/brevo.ts';
import { encryptSettingValue, hashPassword } from '../lib/crypto.ts';
import { isSafeExternalHttpsUrl } from '../lib/net.ts';
import { getDefaultRoleGroup, hasAdminConsolePermission, resolveUserEffectiveRole } from './rbac.ts';
import {
  ENCRYPTED_SETTING_KEYS,
  getBrevoApiKeys,
  getConfiguredDomains,
  getPublicConfig,
  invalidateSettingsCache,
  mapRoleGroupRow,
  type RoleGroupRow
} from './settings-repo.ts';
import { listUserAliases } from './alias.ts';

export async function updateSystemConfig(
  dbOrEnv: D1Database | Env,
  patch: {
    siteName?: string;
    allowRegister?: boolean;
    requireInviteCode?: boolean;
    allowMintAlias?: boolean;
    reservedPrefixes?: string[];
    otpAutoExtract?: boolean;
    workersAiOtpEnabled?: boolean;
    autoTranslate?: boolean;
    translateProvider?: 'auto' | 'openai' | 'deepl' | 'workers_ai' | 'free';
    translateOpenaiBaseUrl?: string;
    translateOpenaiModel?: string;
    translateOpenaiApiKey?: string;
    translateDeeplApiKey?: string;
    defaultTheme?: 'light' | 'dark';
    defaultLang?: 'zh' | 'zh-TW' | 'en' | 'ja' | 'ko' | 'de' | 'fr' | 'es';
    noticeEnabled?: boolean;
    noticeSpeed?: number;
    noticeTitle?: string;
    noticeContent?: string;
    domains?: string[];
    brevoApiKeys?: string[];
    resendApiKey?: string;
    trashRetentionDays?: number;
    auditLogRetentionDays?: number;
    allowCatchAll?: boolean;
    internalDirectSend?: boolean;
    minEmailPrefix?: number;
    globalBanSenders?: string[];
    receiveEnabled?: boolean;
    sendEnabled?: boolean;
    registerVerify?: 'open' | 'close' | 'rule';
    loginVerify?: 'open' | 'close' | 'rule';
    addVerify?: 'open' | 'close' | 'rule';
    registerVerifyCount?: number;
    loginVerifyCount?: number;
    addVerifyCount?: number;
    turnstileSiteKey?: string;
    turnstileSecretKey?: string;
    tgBotEnabled?: boolean;
    tgBotToken?: string;
    tgChatId?: string;
    forwardEnabled?: boolean;
    forwardEmails?: string[];
    forwardRuleMode?: 'all' | 'rule';
    forwardRuleEmails?: string[];
    customWebhookEnabled?: boolean;
    customWebhookUrl?: string;
    customWebhookSecret?: string;
  },
  options?: { hasR2Storage?: boolean; clientIp?: string }
): Promise<SystemConfigPublic> {
  const db = 'DB' in dbOrEnv ? dbOrEnv.DB : dbOrEnv;
  const kek = 'DB' in dbOrEnv ? getSettingsKekCandidates(dbOrEnv)[0] || '' : '';
  const ops: Array<[string, string]> = [];
  const upsert = (key: string, value: string) => {
    ops.push([key, value]);
  };

  if (patch.siteName !== undefined) {
    upsert('site_name', patch.siteName.trim() || 'StarryMail');
  }
  if (patch.allowRegister !== undefined) {
    upsert('allow_register', patch.allowRegister ? 'true' : 'false');
  }
  if (patch.requireInviteCode !== undefined) {
    upsert('require_invite_code', patch.requireInviteCode ? 'true' : 'false');
  }
  if (patch.allowMintAlias !== undefined) {
    upsert('allow_mint_alias', patch.allowMintAlias ? 'true' : 'false');
  }
  if (patch.reservedPrefixes !== undefined) {
    const cleanReserved = Array.from(
      new Set(patch.reservedPrefixes.map((p) => p.trim().toLowerCase()).filter(Boolean))
    );
    upsert('reserved_prefixes_json', JSON.stringify(cleanReserved));
  }
  if (patch.otpAutoExtract !== undefined) {
    upsert('otp_auto_extract', patch.otpAutoExtract ? 'true' : 'false');
  }
  if (patch.workersAiOtpEnabled !== undefined) {
    upsert('workers_ai_otp_enabled', patch.workersAiOtpEnabled ? 'true' : 'false');
  }
  if (patch.autoTranslate !== undefined) {
    upsert('auto_translate', patch.autoTranslate ? 'true' : 'false');
  }
  if (patch.translateProvider !== undefined) {
    upsert('translate_provider', patch.translateProvider);
  }
  if (patch.translateOpenaiBaseUrl !== undefined) {
    const cleanUrl = patch.translateOpenaiBaseUrl.trim().replace(/\/+$/, '');
    if (cleanUrl && !isSafeExternalHttpsUrl(cleanUrl)) {
      throw new HttpError(400, 'OpenAI 兼容接口地址仅支持安全的 HTTPS 公网 URL', 'INVALID_WEBHOOK_URL');
    }
    upsert('translate_openai_base_url', cleanUrl);
  }
  if (patch.translateOpenaiModel !== undefined) {
    upsert('translate_openai_model', patch.translateOpenaiModel.trim());
  }
  if (patch.translateOpenaiApiKey !== undefined) {
    upsert('translate_openai_api_key', patch.translateOpenaiApiKey.trim());
  }
  if (patch.translateDeeplApiKey !== undefined) {
    upsert('translate_deepl_api_key', patch.translateDeeplApiKey.trim());
  }
  if (patch.defaultTheme !== undefined) {
    upsert('default_theme', patch.defaultTheme === 'dark' ? 'dark' : 'light');
  }
  if (patch.defaultLang !== undefined) {
    upsert('default_lang', patch.defaultLang);
  }
  if (patch.noticeEnabled !== undefined) {
    upsert('notice_enabled', patch.noticeEnabled ? 'true' : 'false');
  }
  if (patch.noticeSpeed !== undefined) {
    const clamped = Math.max(4, Math.min(60, Math.round(Number(patch.noticeSpeed) || 18)));
    upsert('notice_speed', String(clamped));
  }
  if (patch.noticeTitle !== undefined) {
    upsert('notice_title', patch.noticeTitle.trim());
  }
  if (patch.noticeContent !== undefined) {
    upsert('notice_content', patch.noticeContent.trim());
  }
  if (patch.domains !== undefined) {
    const clean = Array.from(
      new Set(patch.domains.map((d) => d.trim().toLowerCase().replace(/^@+/, '')).filter(Boolean))
    );
    if (clean.length === 0) {
      throw new HttpError(400, '至少保留一个可用域名', 'DOMAINS_EMPTY');
    }
    upsert('domains_json', JSON.stringify(clean));
  }
  if (patch.brevoApiKeys !== undefined) {
    const cleanKeys = Array.from(new Set(patch.brevoApiKeys.map((k) => k.trim()).filter(Boolean)));
    upsert('brevo_api_keys_json', JSON.stringify(cleanKeys));
  }
  if (patch.resendApiKey !== undefined) {
    upsert('resend_api_key', patch.resendApiKey.trim());
  }
  if (patch.trashRetentionDays !== undefined) {
    const days = Math.min(365, Math.max(1, Math.round(patch.trashRetentionDays)));
    upsert('trash_retention_days', String(days));
  }
  if (patch.auditLogRetentionDays !== undefined) {
    const days = Math.min(365, Math.max(1, Math.round(patch.auditLogRetentionDays)));
    upsert('audit_log_retention_days', String(days));
  }
  if (patch.allowCatchAll !== undefined) {
    upsert('allow_catch_all', patch.allowCatchAll ? 'true' : 'false');
  }
  if (patch.internalDirectSend !== undefined) {
    upsert('internal_direct_send', patch.internalDirectSend ? 'true' : 'false');
  }
  if (patch.minEmailPrefix !== undefined) {
    const minLen = Math.min(32, Math.max(1, Math.round(patch.minEmailPrefix)));
    upsert('min_email_prefix', String(minLen));
  }
  if (patch.globalBanSenders !== undefined) {
    const cleanBan = Array.from(
      new Set(patch.globalBanSenders.map((p) => p.trim().toLowerCase()).filter(Boolean))
    );
    upsert('global_ban_senders_json', JSON.stringify(cleanBan));
  }
  if (patch.receiveEnabled !== undefined) {
    upsert('receive_enabled', patch.receiveEnabled ? 'true' : 'false');
  }
  if (patch.sendEnabled !== undefined) {
    upsert('send_enabled', patch.sendEnabled ? 'true' : 'false');
  }
  if (patch.registerVerify !== undefined) {
    upsert('register_verify', patch.registerVerify);
  }
  if (patch.loginVerify !== undefined) {
    upsert('login_verify', patch.loginVerify);
  }
  if (patch.addVerify !== undefined) {
    upsert('add_verify', patch.addVerify);
  }
  if (patch.registerVerifyCount !== undefined) {
    upsert('register_verify_count', String(Math.min(100, Math.max(1, Math.round(patch.registerVerifyCount)))));
  }
  if (patch.loginVerifyCount !== undefined) {
    upsert('login_verify_count', String(Math.min(100, Math.max(1, Math.round(patch.loginVerifyCount)))));
  }
  if (patch.addVerifyCount !== undefined) {
    upsert('add_verify_count', String(Math.min(100, Math.max(1, Math.round(patch.addVerifyCount)))));
  }
  if (patch.turnstileSiteKey !== undefined) {
    upsert('turnstile_site_key', patch.turnstileSiteKey.trim());
  }
  if (patch.turnstileSecretKey !== undefined) {
    upsert('turnstile_secret_key', patch.turnstileSecretKey.trim());
  }
  if (patch.tgBotEnabled !== undefined) {
    upsert('tg_bot_enabled', patch.tgBotEnabled ? 'true' : 'false');
  }
  if (patch.tgBotToken !== undefined) {
    upsert('tg_bot_token', patch.tgBotToken.trim());
  }
  if (patch.tgChatId !== undefined) {
    upsert('tg_chat_id', patch.tgChatId.trim());
  }
  if (patch.forwardEnabled !== undefined) {
    upsert('forward_enabled', patch.forwardEnabled ? 'true' : 'false');
  }
  if (patch.forwardEmails !== undefined) {
    const cleanForwards = Array.from(
      new Set(patch.forwardEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
    );
    for (const addr of cleanForwards) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
        throw new HttpError(400, `转发目标邮箱格式无效：${addr}`, 'INVALID_EMAIL');
      }
    }
    upsert('forward_emails_json', JSON.stringify(cleanForwards));
  }
  if (patch.forwardRuleMode !== undefined) {
    upsert('forward_rule_mode', patch.forwardRuleMode === 'rule' ? 'rule' : 'all');
  }
  if (patch.forwardRuleEmails !== undefined) {
    const cleanRuleEmails = Array.from(
      new Set(patch.forwardRuleEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
    );
    upsert('forward_rule_emails_json', JSON.stringify(cleanRuleEmails));
  }
  if (patch.customWebhookEnabled !== undefined) {
    upsert('custom_webhook_enabled', patch.customWebhookEnabled ? 'true' : 'false');
  }
  if (patch.customWebhookUrl !== undefined) {
    const cleanUrl = patch.customWebhookUrl.trim();
    if (cleanUrl && !isSafeExternalHttpsUrl(cleanUrl)) {
      throw new HttpError(400, 'Webhook 地址仅支持安全的 HTTPS 公网 URL', 'INVALID_WEBHOOK_URL');
    }
    upsert('custom_webhook_url', cleanUrl);
  }
  if (patch.customWebhookSecret !== undefined) {
    upsert('custom_webhook_secret', patch.customWebhookSecret.trim());
  }

  if (ops.length > 0) {
    const encryptedOps: Array<[string, string]> = [];
    for (const [k, v] of ops) {
      if (ENCRYPTED_SETTING_KEYS.has(k) && kek && v) {
        encryptedOps.push([k, await encryptSettingValue(v, kek, k)]);
      } else {
        encryptedOps.push([k, v]);
      }
    }
    const stmtSql =
      'INSERT INTO system_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value';
    if (typeof db.batch === 'function') {
      await db.batch(encryptedOps.map(([k, v]) => db.prepare(stmtSql).bind(k, v)));
    } else {
      for (const [k, v] of encryptedOps) {
        await db.prepare(stmtSql).bind(k, v).run();
      }
    }
    invalidateSettingsCache(db);
  }

  return getPublicConfig(dbOrEnv, options);
}

export async function diagnoseBrevoKeys(
  dbOrEnv: D1Database | Env,
  overrideKeys?: string[],
  fetcher?: typeof fetch
): Promise<BrevoKeyDiagnostic[]> {
  const keys =
    overrideKeys && overrideKeys.length > 0
      ? overrideKeys.map((k) => k.trim()).filter(Boolean)
      : await getBrevoApiKeys(dbOrEnv);
  if (keys.length === 0) {
    throw new HttpError(400, '尚未填写任何 Brevo API Key', 'BREVO_KEY_MISSING');
  }
  return checkBrevoApiKeys(keys, fetcher);
}

export async function sendBrevoDiagnosticTest(
  dbOrEnv: D1Database | Env,
  input: { fromAddress: string; toAddress: string },
  fetcher?: typeof fetch
): Promise<{ messageIds: string[] }> {
  const keys = await getBrevoApiKeys(dbOrEnv);
  const res = await dispatchBrevoEmail(
    keys,
    {
      sender: { name: 'StarryMail Diagnostic', email: input.fromAddress.trim() },
      to: [{ address: input.toAddress.trim() }],
      subject: 'StarryMail · Brevo 发信链路诊断测试',
      textContent: `此邮件由 StarryMail 管理控制台发出，用于验证发信域名与 Brevo API Key 连通性。\n发送时间：${new Date().toISOString()}`,
      htmlContent: `<p>此邮件由 <strong>StarryMail</strong> 管理控制台发出，用于验证发信域名与 Brevo API Key 连通性。</p><p>发送时间：${new Date().toISOString()}</p>`
    },
    fetcher
  );
  return { messageIds: res.messageIds };
}

export async function listUsers(
  db: D1Database,
  sort: 'asc' | 'desc' = 'desc'
): Promise<AdminUserItem[]> {
  const order = sort === 'asc' ? 'ASC' : 'DESC';
  const { results } = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.avatar_url, u.role, u.role_id, u.status, u.sent_reset_at, u.created_at,
              COALESCE(ac.alias_count, 0) AS alias_count,
              COALESCE(ec.inbound_count, 0) AS inbound_count,
              COALESCE(ec.outbound_count, 0) AS outbound_count
       FROM users u
       LEFT JOIN (
         SELECT user_id, COUNT(*) AS alias_count
         FROM aliases
         GROUP BY user_id
       ) ac ON ac.user_id = u.id
       LEFT JOIN (
         SELECT user_id,
                SUM(CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END) AS inbound_count,
                SUM(CASE WHEN direction = 'outbound' THEN 1 ELSE 0 END) AS outbound_count
         FROM emails
         WHERE is_draft = 0
         GROUP BY user_id
       ) ec ON ec.user_id = u.id
       ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END ASC, u.id ${order}`
    )
    .all<{
      id: number;
      email: string;
      name: string;
      avatar_url?: string;
      role: 'admin' | 'member';
      role_id: number | null;
      status: 'active' | 'disabled';
      sent_reset_at: string | null;
      created_at: string;
      alias_count: number;
      inbound_count: number;
      outbound_count: number;
    }>();

  // Load role groups once to avoid N+1 queries per user
  const { results: roleRows } = await db
    .prepare('SELECT * FROM role_groups ORDER BY sort_order ASC, id ASC')
    .all<RoleGroupRow>();
  const allRoles = roleRows.map(mapRoleGroupRow);
  const rolesById = new Map(allRoles.map((rg) => [rg.id, rg]));
  const defaultRole = allRoles.find((rg) => rg.isDefault) || allRoles.find((rg) => rg.name === '标准成员');
  const adminRole = allRoles.find((rg) => rg.permissions.includes('admin:console'));

  const out: AdminUserItem[] = [];
  for (const r of results) {
    const matchedRole =
      (r.role_id ? rolesById.get(r.role_id) : undefined) ||
      (r.role === 'admin' ? adminRole : defaultRole);
    const effective = matchedRole || (await resolveUserEffectiveRole(db, r.role, r.role_id));
    out.push({
      id: r.id,
      email: r.email,
      name: r.name,
    avatarUrl: r.avatar_url || '',
      role: r.role,
      roleId: r.role_id ?? effective.id,
      roleGroupName: effective.name,
      effectiveRole: effective,
      status: r.status,
      createdAt: r.created_at,
      aliasCount: Number(r.alias_count || 0),
      inboundCount: Number(r.inbound_count || 0),
      outboundCount: Number(r.outbound_count || 0),
      sentResetAt: r.sent_reset_at || null
    });
  }
  return out;
}

export async function listAdminEmailDirectory(db: D1Database): Promise<AdminDirectoryUser[]> {
  const users = await listUsers(db, 'desc');
  const { results: aliasRows } = await db
    .prepare(
      `SELECT a.id, a.user_id, a.address, a.label, a.is_primary, a.status,
              COALESCE(ec.inbound_count, 0) AS inbound_count,
              COALESCE(ec.outbound_count, 0) AS outbound_count
       FROM aliases a
       LEFT JOIN (
         SELECT alias_id,
                SUM(CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END) AS inbound_count,
                SUM(CASE WHEN direction = 'outbound' THEN 1 ELSE 0 END) AS outbound_count
         FROM emails
         WHERE is_draft = 0
         GROUP BY alias_id
       ) ec ON ec.alias_id = a.id
       ORDER BY a.is_primary DESC, a.id DESC`
    )
    .all<{
      id: number;
      user_id: number;
      address: string;
      label: string;
      is_primary: number;
      status: 'active' | 'muted';
      inbound_count: number;
      outbound_count: number;
    }>();

  const aliasesByUser = new Map<number, AdminDirectoryAlias[]>();
  for (const row of aliasRows) {
    const inboundCount = Number(row.inbound_count || 0);
    const outboundCount = Number(row.outbound_count || 0);
    const list = aliasesByUser.get(row.user_id) || [];
    list.push({
      id: row.id,
      address: row.address,
      label: row.label,
      isPrimary: row.is_primary === 1,
      status: row.status,
      inboundCount,
      outboundCount,
      totalCount: inboundCount + outboundCount
    });
    aliasesByUser.set(row.user_id, list);
  }

  // Administrators first at the top of the directory, followed by ordinary members
  const sortedUsers = [...users].sort((a, b) => {
    const aIsAdmin = a.role === 'admin' || Boolean(a.effectiveRole?.permissions.includes('admin:console'));
    const bIsAdmin = b.role === 'admin' || Boolean(b.effectiveRole?.permissions.includes('admin:console'));
    if (aIsAdmin !== bIsAdmin) return aIsAdmin ? -1 : 1;
    return b.id - a.id;
  });

  return sortedUsers.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    roleGroupName: u.roleGroupName || (u.role === 'admin' ? '超级管理员' : '标准成员'),
    inboundCount: u.inboundCount,
    outboundCount: u.outboundCount,
    totalCount: u.inboundCount + u.outboundCount,
    aliases: aliasesByUser.get(u.id) || []
  }));
}

export async function createAdminUser(
  db: D1Database,
  input: { localPart: string; domain?: string; password: string; name?: string; roleId?: number; role?: 'admin' | 'member' }
): Promise<AdminUserItem> {
  const localPart = input.localPart.trim().toLowerCase();
  if (!isValidLocalPart(localPart)) {
    throw new HttpError(400, '邮箱前缀格式无效（不支持 + 或连续/末尾小数点）', 'INVALID_PREFIX');
  }
  const domains = await getConfiguredDomains(db);
  const chosenDomain = (input.domain || domains[0]).trim().toLowerCase().replace(/^@+/, '');
  if (!domains.includes(chosenDomain)) {
    throw new HttpError(400, '所选域名不在允许列表中', 'DOMAIN_NOT_ALLOWED');
  }
  const fullEmail = `${localPart}@${chosenDomain}`;
  const existing = await db.prepare('SELECT id FROM users WHERE email = ?').bind(fullEmail).first();
  const existingAlias = await db.prepare('SELECT id FROM aliases WHERE address = ?').bind(fullEmail).first();
  if (existing || existingAlias) {
    throw new HttpError(409, '该邮箱地址已存在', 'EMAIL_EXISTS');
  }

  let roleId = input.roleId ?? null;
  if (!roleId) {
    const def = await getDefaultRoleGroup(db);
    roleId = def?.id ?? null;
  }

  const effective = await resolveUserEffectiveRole(db, input.role || 'member', roleId);
  const grantsAdmin = input.role === 'admin' || effective.permissions.includes('admin:console');
  if (grantsAdmin) {
    const existingAdmin = await db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").first<{ id: number }>();
    if (existingAdmin) {
      throw new HttpError(400, '系统仅允许存在唯一管理员账号', 'SINGLE_ADMIN_ONLY');
    }
  }

  const now = new Date().toISOString();
  const passwordHash = await hashPassword(input.password);
  const userRole = grantsAdmin ? 'admin' : 'member';
  const displayName = (input.name || localPart).trim();

  let userId = 0;
  try {
    const insert = await db
      .prepare(
        'INSERT INTO users (email, name, password_hash, role, role_id, status, token_version, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
      )
      .bind(fullEmail, displayName, passwordHash, userRole, roleId, 'active', now)
      .run();

    userId = Number(insert.meta.last_row_id);
    await db
      .prepare(
        'INSERT INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, 100, ?)'
      )
      .bind(userId, fullEmail, localPart, chosenDomain, 'Primary', 'active', now)
      .run();
  } catch (err: unknown) {
    if (userId > 0) {
      await db.prepare('DELETE FROM aliases WHERE user_id = ?').bind(userId).run().catch(() => {});
      await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run().catch(() => {});
    }
    if (/unique/i.test(err instanceof Error ? err.message : String(err))) {
      throw new HttpError(409, '该邮箱地址已存在', 'EMAIL_EXISTS');
    }
    throw err;
  }

  const effectiveAfter = await resolveUserEffectiveRole(db, userRole, roleId);
  return {
    id: userId,
    email: fullEmail,
    name: displayName,
    role: userRole,
    roleId: roleId ?? effectiveAfter.id,
    roleGroupName: effectiveAfter.name,
    effectiveRole: effectiveAfter,
    status: 'active',
    createdAt: now,
    aliasCount: 1,
    inboundCount: 0,
    outboundCount: 0,
    sentResetAt: null
  };
}

export async function setUserStatusOrRole(
  db: D1Database,
  adminUserId: number,
  targetUserId: number,
  patch: { status?: 'active' | 'disabled'; role?: 'admin' | 'member'; roleId?: number; password?: string }
): Promise<void> {
  if (adminUserId === targetUserId && patch.status === 'disabled') {
    throw new HttpError(400, '不可停用当前登录的管理员自身账号', 'SELF_DISABLE_FORBIDDEN');
  }
  const existingTarget = await db.prepare('SELECT id FROM users WHERE id = ?').bind(targetUserId).first<{ id: number }>();
  if (!existingTarget) {
    throw new HttpError(404, '用户不存在', 'USER_NOT_FOUND');
  }
  if (patch.status) {
    await db
      .prepare('UPDATE users SET status = ?, token_version = token_version + 1 WHERE id = ?')
      .bind(patch.status, targetUserId)
      .run();
    if (patch.status === 'disabled') {
      await db
        .prepare('UPDATE api_keys SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
        .bind(new Date().toISOString(), targetUserId)
        .run();
    }
  }
  if (patch.role) {
    if (patch.role === 'admin' && targetUserId !== adminUserId) {
      throw new HttpError(400, '系统仅允许存在唯一管理员账号', 'SINGLE_ADMIN_ONLY');
    }
    if (patch.role !== 'admin' && targetUserId === adminUserId) {
      throw new HttpError(400, '不可移除当前管理员自身的管理身份', 'SELF_DEMOTE_FORBIDDEN');
    }
    await db.prepare('UPDATE users SET role = ? WHERE id = ?').bind(patch.role, targetUserId).run();
  }
  if (patch.roleId !== undefined) {
    const roleRow = await db.prepare('SELECT id, permissions_json FROM role_groups WHERE id = ?').bind(patch.roleId).first<{
      id: number;
      permissions_json: string;
    }>();
    if (!roleRow) {
      throw new HttpError(404, '目标身份组不存在', 'ROLE_NOT_FOUND');
    }
    const grantsAdmin = hasAdminConsolePermission(roleRow.permissions_json);
    if (grantsAdmin && targetUserId !== adminUserId) {
      throw new HttpError(400, '系统仅允许存在唯一管理员账号', 'SINGLE_ADMIN_ONLY');
    }
    if (adminUserId === targetUserId && !grantsAdmin) {
      throw new HttpError(400, '不可移除当前管理员自身的管理身份组', 'SELF_DEMOTE_FORBIDDEN');
    }
    await db
      .prepare('UPDATE users SET role_id = ?, role = ? WHERE id = ?')
      .bind(patch.roleId, grantsAdmin ? 'admin' : patch.role || 'member', targetUserId)
      .run();
  }
  if (patch.password) {
    const nextHash = await hashPassword(patch.password);
    await db
      .prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
      .bind(nextHash, targetUserId)
      .run();
    await db
      .prepare('UPDATE api_keys SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .bind(new Date().toISOString(), targetUserId)
      .run();
  }
}

export async function deleteAdminUser(dbOrEnv: D1Database | Env, adminUserId: number, targetUserId: number): Promise<boolean> {
  const env: Env = 'DB' in dbOrEnv ? dbOrEnv : { DB: dbOrEnv };
  const db = env.DB;
  if (adminUserId === targetUserId) {
    throw new HttpError(400, '不可删除当前登录管理员自身', 'SELF_DELETE_FORBIDDEN');
  }
  while (true) {
    const { results: emailIds } = await db
      .prepare('SELECT id FROM emails WHERE user_id = ? LIMIT 500')
      .bind(targetUserId)
      .all<{ id: number }>();
    if (emailIds.length === 0) break;
    await purgeEmailsByIds(env, emailIds.map((e) => e.id));
    if (emailIds.length < 500) break;
  }
  await db.prepare('DELETE FROM mail_rules WHERE user_id = ?').bind(targetUserId).run();
  await db.prepare('DELETE FROM reply_templates WHERE user_id = ?').bind(targetUserId).run();
  await db.prepare('DELETE FROM invite_usages WHERE user_id = ?').bind(targetUserId).run();
  await db.prepare('DELETE FROM api_keys WHERE user_id = ?').bind(targetUserId).run();
  await db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').bind(targetUserId).run();
  await db.prepare('DELETE FROM aliases WHERE user_id = ?').bind(targetUserId).run();
  const res = await db.prepare('DELETE FROM users WHERE id = ?').bind(targetUserId).run();
  const removed = Number(res.meta.changes || 0) > 0;
  if (removed) {
    const { disconnectRealtimeUser } = await import('../lib/realtime.ts');
    await disconnectRealtimeUser(env, targetUserId);
  }
  return removed;
}

export async function batchDeleteAdminUsers(
  dbOrEnv: D1Database | Env,
  adminUserId: number,
  userIds: number[]
): Promise<{ deleted: number }> {
  const env: Env = 'DB' in dbOrEnv ? dbOrEnv : { DB: dbOrEnv };
  const uniqueIds = Array.from(new Set(userIds));
  let deleted = 0;
  for (const uid of uniqueIds) {
    if (uid === adminUserId) continue;
    const removed = await deleteAdminUser(env, adminUserId, uid);
    if (removed) deleted++;
  }
  return { deleted };
}

export async function resetUserSendQuota(db: D1Database, targetUserId: number): Promise<string> {
  const existing = await db.prepare('SELECT id FROM users WHERE id = ?').bind(targetUserId).first();
  if (!existing) throw new HttpError(404, '用户不存在', 'USER_NOT_FOUND');
  const now = new Date().toISOString();
  await db.prepare('UPDATE users SET sent_reset_at = ? WHERE id = ?').bind(now, targetUserId).run();
  return now;
}

export async function listUserAliasesForAdmin(db: D1Database, targetUserId: number): Promise<AliasItem[]> {
  const existing = await db.prepare('SELECT id FROM users WHERE id = ?').bind(targetUserId).first();
  if (!existing) throw new HttpError(404, '用户不存在', 'USER_NOT_FOUND');
  return listUserAliases(db, targetUserId);
}

export async function deleteUserAliasForAdmin(
  db: D1Database,
  targetUserId: number,
  aliasId: number
): Promise<void> {
  const row = await db
    .prepare('SELECT id, is_primary FROM aliases WHERE id = ? AND user_id = ?')
    .bind(aliasId, targetUserId)
    .first<{ id: number; is_primary: number }>();
  if (!row) throw new HttpError(404, '邮箱地址不存在', 'ALIAS_NOT_FOUND');
  if (row.is_primary === 1) {
    throw new HttpError(400, '用户主登录邮箱不可直接移除', 'PRIMARY_ALIAS_PROTECTED');
  }
  await db.prepare('DELETE FROM aliases WHERE id = ? AND user_id = ?').bind(aliasId, targetUserId).run();
}

const ANALYTICS_CACHE_TTL_MS = 20_000;
const analyticsCache = new WeakMap<D1Database, { data: AdminAnalyticsSummary; expiresAt: number }>();

export async function getAdminAnalytics(db: D1Database): Promise<AdminAnalyticsSummary> {
  const now = Date.now();
  const cached = analyticsCache.get(db);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }
  const trendCutoff = new Date(now - 30 * 86_400_000).toISOString();
  const sendersCutoff = new Date(now - 90 * 86_400_000).toISOString();
  const [userRow, aliasRow, emailRow, { results: trendRows }, { results: senderRows }] = await Promise.all([
    db
      .prepare(
        `SELECT
          COUNT(*) AS total_users,
          SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_users,
          SUM(CASE WHEN status = 'disabled' THEN 1 ELSE 0 END) AS disabled_users
         FROM users`
      )
      .first<{ total_users: number | null; active_users: number | null; disabled_users: number | null }>(),
    db.prepare('SELECT COUNT(*) AS total_aliases FROM aliases').first<{ total_aliases: number | null }>(),
    db
      .prepare(
        `SELECT
          COUNT(*) AS total_emails,
          SUM(CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END) AS inbound_emails,
          SUM(CASE WHEN direction = 'inbound' AND deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS inbound_trash,
          SUM(CASE WHEN direction = 'outbound' THEN 1 ELSE 0 END) AS outbound_emails,
          SUM(CASE WHEN direction = 'outbound' AND deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS outbound_trash,
          SUM(CASE WHEN otp_code IS NOT NULL THEN 1 ELSE 0 END) AS otp_emails,
          SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS trash_emails
         FROM emails
         WHERE is_draft = 0`
      )
      .first<{
        total_emails: number | null;
        inbound_emails: number | null;
        inbound_trash: number | null;
        outbound_emails: number | null;
        outbound_trash: number | null;
        otp_emails: number | null;
        trash_emails: number | null;
      }>(),
    db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day,
          SUM(CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END) AS inbound,
          SUM(CASE WHEN direction = 'outbound' THEN 1 ELSE 0 END) AS outbound
         FROM emails
         WHERE is_draft = 0 AND created_at >= ?
         GROUP BY day
         ORDER BY day DESC
         LIMIT 7`
      )
      .bind(trendCutoff)
      .all<{ day: string; inbound: number | null; outbound: number | null }>(),
    db
      .prepare(
        `SELECT LOWER(from_address) AS sender, COUNT(*) AS cnt
         FROM emails
         WHERE direction = 'inbound' AND is_draft = 0 AND created_at >= ?
         GROUP BY LOWER(from_address)
         ORDER BY cnt DESC
         LIMIT 5`
      )
      .bind(sendersCutoff)
      .all<{ sender: string; cnt: number }>()
  ]);

  const result: AdminAnalyticsSummary = {
    totalUsers: Number(userRow?.total_users || 0),
    activeUsers: Number(userRow?.active_users || 0),
    disabledUsers: Number(userRow?.disabled_users || 0),
    totalAliases: Number(aliasRow?.total_aliases || 0),
    totalEmails: Number(emailRow?.total_emails || 0),
    inboundEmails: Number(emailRow?.inbound_emails || 0),
    inboundTrash: Number(emailRow?.inbound_trash || 0),
    outboundEmails: Number(emailRow?.outbound_emails || 0),
    outboundTrash: Number(emailRow?.outbound_trash || 0),
    otpEmails: Number(emailRow?.otp_emails || 0),
    trashEmails: Number(emailRow?.trash_emails || 0),
    dailyTrend: [...trendRows]
      .reverse()
      .map((r) => ({ date: r.day, inbound: Number(r.inbound || 0), outbound: Number(r.outbound || 0) })),
    topSenders: senderRows.map((r) => ({ sender: r.sender, count: Number(r.cnt || 0) }))
  };
  analyticsCache.set(db, { data: result, expiresAt: now + ANALYTICS_CACHE_TTL_MS });
  return result;
}

export async function listInviteCodes(db: D1Database): Promise<InviteCodeItem[]> {
  const { results } = await db
    .prepare(
      `SELECT ic.id, ic.code, ic.role_id, ic.max_uses, ic.used_count, ic.expires_at, ic.created_at,
              rg.name AS role_name
       FROM invite_codes ic
       LEFT JOIN role_groups rg ON rg.id = ic.role_id
       ORDER BY ic.id DESC`
    )
    .all<{
      id: number;
      code: string;
      role_id: number | null;
      role_name: string | null;
      max_uses: number;
      used_count: number;
      expires_at: string | null;
      created_at: string;
    }>();

  return results.map((r) => ({
    id: r.id,
    code: r.code,
    roleId: r.role_id ?? null,
    roleName: r.role_name ?? null,
    maxUses: r.max_uses,
    usedCount: r.used_count,
    expiresAt: r.expires_at,
    createdAt: r.created_at
  }));
}

export async function createInviteCode(
  db: D1Database,
  input: { code?: string; roleId?: number | null; maxUses?: number; expiresInDays?: number; expiresAt?: string | null }
): Promise<InviteCodeItem> {
  const randomCode = `SM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const code = (input.code || randomCode).trim();
  if (!code) throw new HttpError(400, '注册码不能为空', 'INVITE_CODE_EMPTY');

  const dup = await db.prepare('SELECT id FROM invite_codes WHERE UPPER(code) = UPPER(?)').bind(code).first();
  if (dup) throw new HttpError(409, '该注册码已存在', 'INVITE_CODE_EXISTS');

  let roleId: number | null = input.roleId ?? null;
  let roleName: string | null = null;
  if (roleId) {
    const roleRow = await db.prepare('SELECT id, name, permissions_json FROM role_groups WHERE id = ?').bind(roleId).first<{
      id: number;
      name: string;
      permissions_json: string;
    }>();
    if (!roleRow) throw new HttpError(404, '目标权限身份不存在', 'ROLE_NOT_FOUND');
    try {
      const perms = JSON.parse(roleRow.permissions_json || '[]') as string[];
      if (Array.isArray(perms) && perms.includes('admin:console')) {
        throw new HttpError(403, '注册码不可绑定包含管理员权限的角色组', 'ADMIN_ROLE_FORBIDDEN');
      }
    } catch (err) {
      if (err instanceof HttpError) throw err;
    }
    roleName = roleRow.name;
  }

  const rawMax = input.maxUses === undefined || input.maxUses === null ? 0 : Math.floor(Number(input.maxUses));
  const maxUses = Number.isFinite(rawMax) && rawMax >= 0 ? Math.min(99999, rawMax) : 0;
  let expiresAt: string | null = null;
  if (input.expiresAt) {
    const raw = input.expiresAt.trim();
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (ymd) {
      const y = Number(ymd[1]);
      const m = Number(ymd[2]);
      const d = Number(ymd[3]);
      const dt = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
        throw new HttpError(400, '过期时间不是有效的日历日期', 'INVALID_DATE');
      }
      expiresAt = dt.toISOString();
    } else {
      const dt = new Date(raw);
      if (Number.isNaN(dt.getTime())) {
        throw new HttpError(400, '过期时间格式无效', 'INVALID_DATE');
      }
      expiresAt = dt.toISOString();
    }
  } else if (input.expiresInDays && input.expiresInDays > 0) {
    expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000).toISOString();
  }

  const now = new Date().toISOString();
  let insert;
  try {
    insert = await db
      .prepare(
        'INSERT INTO invite_codes (code, role_id, max_uses, used_count, expires_at, created_at) VALUES (?, ?, ?, 0, ?, ?)'
      )
      .bind(code, roleId, maxUses, expiresAt, now)
      .run();
  } catch (err: unknown) {
    if (/unique/i.test(err instanceof Error ? err.message : String(err))) {
      throw new HttpError(409, '该注册码已存在', 'INVITE_CODE_EXISTS');
    }
    throw err;
  }

  return {
    id: Number(insert.meta.last_row_id),
    code,
    roleId,
    roleName,
    maxUses,
    usedCount: 0,
    expiresAt,
    createdAt: now
  };
}

export async function listInviteUsages(db: D1Database, inviteId: number): Promise<InviteUsageItem[]> {
  const { results } = await db
    .prepare('SELECT id, invite_id, user_id, user_email, used_at FROM invite_usages WHERE invite_id = ? ORDER BY id DESC')
    .bind(inviteId)
    .all<{ id: number; invite_id: number; user_id: number; user_email: string; used_at: string }>();

  return results.map((r) => ({
    id: r.id,
    inviteId: r.invite_id,
    userId: r.user_id,
    userEmail: r.user_email,
    usedAt: r.used_at
  }));
}

export async function cleanupUnusedInviteCodes(db: D1Database): Promise<{ count: number }> {
  const now = new Date().toISOString();
  const { results } = await db
    .prepare(
      'SELECT id FROM invite_codes WHERE (max_uses > 0 AND used_count >= max_uses) OR (expires_at IS NOT NULL AND expires_at < ?)'
    )
    .bind(now)
    .all<{ id: number }>();
  if (results.length === 0) return { count: 0 };
  const ids = results.map((r) => r.id);
  let deleted = 0;
  for (const part of chunk(ids, 80)) {
    const placeholders = part.map(() => '?').join(',');
    await db.prepare(`DELETE FROM invite_usages WHERE invite_id IN (${placeholders})`).bind(...part).run();
    const res = await db.prepare(`DELETE FROM invite_codes WHERE id IN (${placeholders})`).bind(...part).run();
    deleted += Number(res.meta.changes || 0);
  }
  return { count: deleted };
}

export async function deleteInviteCode(db: D1Database, id: number): Promise<void> {
  await db.prepare('DELETE FROM invite_usages WHERE invite_id = ?').bind(id).run();
  await db.prepare('DELETE FROM invite_codes WHERE id = ?').bind(id).run();
}
