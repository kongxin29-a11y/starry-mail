import { buildSnippet, extractOtpCode, normalizeThreadKey, splitAddressParts } from '@relay-mail/shared';
import type { Env } from '../env.ts';
import { hashPassword } from '../lib/crypto.ts';
import { ensureSchema } from './schema.ts';

const seededDbs = new WeakMap<object, Promise<void>>();

export async function ensureSeeded(env: Env): Promise<void> {
  await ensureSchema(env.DB);
  const existing = seededDbs.get(env.DB);
  if (existing) return existing;

  const task = runSeed(env).catch((error) => {
    seededDbs.delete(env.DB);
    throw error;
  });
  seededDbs.set(env.DB, task);
  return task;
}

export function resetSeedCacheForTests(db: D1Database): void {
  seededDbs.delete(db);
}

async function setSettingIfAbsent(db: D1Database, key: string, value: string): Promise<void> {
  await db.prepare('INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)').bind(key, value).run();
}

async function runSeed(env: Env): Promise<void> {
  const domains = (env.DOMAINS || 'example.com,relay.dev,mail.local')
    .split(/[\s,;]+/)
    .map((d) => d.trim().toLowerCase().replace(/^@+/, ''))
    .filter(Boolean);

  await setSettingIfAbsent(env.DB, 'site_name', env.SITE_NAME || 'StarryMail');
  await setSettingIfAbsent(env.DB, 'allow_register', 'true');
  await setSettingIfAbsent(env.DB, 'require_invite_code', 'false');
  await setSettingIfAbsent(env.DB, 'allow_mint_alias', 'true');
  await setSettingIfAbsent(
    env.DB,
    'reserved_prefixes_json',
    JSON.stringify(['admin', 'root', 'postmaster', 'abuse', 'support'])
  );
  await setSettingIfAbsent(env.DB, 'otp_auto_extract', 'true');
  await setSettingIfAbsent(env.DB, 'auto_translate', 'true');
  await setSettingIfAbsent(env.DB, 'default_theme', 'light');
  await setSettingIfAbsent(env.DB, 'notice_enabled', 'true');
  await setSettingIfAbsent(env.DB, 'notice_title', '欢迎使用 StarryMail');
  await setSettingIfAbsent(
    env.DB,
    'notice_content',
    '本项目仅供学习交流，禁止用于违法业务\n请遵守当地法规，作者不承担任何法律责任'
  );
  await setSettingIfAbsent(env.DB, 'domains_json', JSON.stringify(domains.length ? domains : ['example.com']));
  await setSettingIfAbsent(
    env.DB,
    'brevo_api_keys_json',
    JSON.stringify(env.BREVO_API_KEY ? [env.BREVO_API_KEY] : [])
  );
  await setSettingIfAbsent(env.DB, 'trash_retention_days', '30');
  await setSettingIfAbsent(env.DB, 'allow_catch_all', 'false');
  await setSettingIfAbsent(env.DB, 'internal_direct_send', 'true');
  await setSettingIfAbsent(env.DB, 'receive_enabled', 'true');
  await setSettingIfAbsent(env.DB, 'send_enabled', 'true');
  await setSettingIfAbsent(env.DB, 'min_email_prefix', '1');
  await setSettingIfAbsent(env.DB, 'global_ban_senders_json', '[]');
  await setSettingIfAbsent(env.DB, 'register_verify', 'close');
  await setSettingIfAbsent(env.DB, 'login_verify', 'close');
  await setSettingIfAbsent(env.DB, 'add_verify', 'close');
  await setSettingIfAbsent(env.DB, 'register_verify_count', '1');
  await setSettingIfAbsent(env.DB, 'login_verify_count', '1');
  await setSettingIfAbsent(env.DB, 'add_verify_count', '1');
  await setSettingIfAbsent(env.DB, 'tg_bot_enabled', 'false');
  await setSettingIfAbsent(env.DB, 'forward_enabled', 'false');
  await setSettingIfAbsent(env.DB, 'forward_rule_mode', 'all');
  await setSettingIfAbsent(env.DB, 'forward_rule_emails_json', '[]');
  await setSettingIfAbsent(env.DB, 'custom_webhook_enabled', 'false');

  const seedNow = new Date().toISOString();
  const existingRoles = await env.DB.prepare('SELECT COUNT(*) as total FROM role_groups').first<{ total: number }>();
  if ((existingRoles?.total ?? 0) === 0) {
    await env.DB.prepare(
      `INSERT INTO role_groups (name, description, is_default, is_system, permissions_json, max_aliases, send_mode, send_limit, avail_domains_json, ban_patterns_json, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        '超级管理员',
        '拥有全站系统配置、权限分配、审计与无限收发控制权',
        0,
        1,
        JSON.stringify([
          'alias:mint',
          'alias:delete',
          'email:send',
          'email:trash_restore',
          'email:permanent_delete',
          'email:translate',
          'user:delete',
          'admin:console'
        ]),
        0,
        'unlimited',
        0,
        '[]',
        '[]',
        1,
        seedNow
      )
      .run();

    await env.DB.prepare(
      `INSERT INTO role_groups (name, description, is_default, is_system, permissions_json, max_aliases, send_mode, send_limit, avail_domains_json, ban_patterns_json, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        '标准成员',
        '新用户注册默认分组，可自由派生域邮箱并正常收发邮件',
        1,
        1,
        JSON.stringify([
          'alias:mint',
          'alias:delete',
          'email:send',
          'email:trash_restore',
          'email:permanent_delete',
          'email:translate',
          'user:delete'
        ]),
        0,
        'unlimited',
        0,
        '[]',
        '[]',
        2,
        seedNow
      )
      .run();

    await env.DB.prepare(
      `INSERT INTO role_groups (name, description, is_default, is_system, permissions_json, max_aliases, send_mode, send_limit, avail_domains_json, ban_patterns_json, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        '受限访客',
        '仅保留主邮箱查收与验证码提取能力，禁止派生新号及外发邮件',
        0,
        0,
        JSON.stringify(['email:trash_restore', 'email:translate']),
        1,
        'ban',
        0,
        '[]',
        '[]',
        3,
        seedNow
      )
      .run();
  }

  const migratedRow = await env.DB.prepare("SELECT value FROM system_settings WHERE key = 'rbac_v2_migrated'").first<{
    value: string;
  }>();
  if (!migratedRow) {
    const sysRoles = await env.DB.prepare('SELECT id, name, permissions_json FROM role_groups').all<{
      id: number;
      name: string;
      permissions_json: string;
    }>();
    for (const r of sysRoles.results) {
      let perms: string[] = [];
      try {
        perms = JSON.parse(r.permissions_json);
      } catch {
        perms = [];
      }
      let changed = false;
      const addPerm = (k: string) => {
        if (!perms.includes(k)) {
          perms.push(k);
          changed = true;
        }
      };
      if (r.name === '超级管理员') {
        addPerm('alias:delete');
        addPerm('email:translate');
        addPerm('user:delete');
      } else if (r.name === '标准成员') {
        addPerm('alias:delete');
        addPerm('email:translate');
        addPerm('user:delete');
      } else if (r.name === '受限访客') {
        addPerm('email:translate');
      }
      if (changed) {
        await env.DB.prepare('UPDATE role_groups SET permissions_json = ? WHERE id = ?')
          .bind(JSON.stringify(perms), r.id)
          .run();
      }
    }
    await setSettingIfAbsent(env.DB, 'rbac_v2_migrated', 'true');
  }

  const adminRoleRow = await env.DB.prepare("SELECT id FROM role_groups WHERE name = '超级管理员' LIMIT 1").first<{
    id: number;
  }>();
  const memberRoleRow = await env.DB.prepare("SELECT id FROM role_groups WHERE is_default = 1 LIMIT 1").first<{
    id: number;
  }>();

  const adminEmail = (env.ADMIN_EMAIL || 'admin@example.com').trim().toLowerCase();
  const { localPart, domain } = splitAddressParts(adminEmail);
  const effectiveDomain = domain || domains[0] || 'example.com';
  const normalizedAdmin = `${localPart}@${effectiveDomain}`;

  const existingAdmin = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(normalizedAdmin).first<{ id: number }>();
  let adminUserId = existingAdmin?.id;

  if (!adminUserId) {
    const now = new Date().toISOString();
    const initialPassword = env.ADMIN_PASSWORD || 'admin123456';
    const passwordHash = await hashPassword(initialPassword);
    const userInsert = await env.DB.prepare(
      'INSERT INTO users (email, name, password_hash, role, role_id, status, token_version, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
    )
      .bind(normalizedAdmin, 'Admin', passwordHash, 'admin', adminRoleRow?.id ?? null, 'active', now)
      .run();
    adminUserId = Number(userInsert.meta.last_row_id);

    await env.DB.prepare(
      'INSERT OR IGNORE INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, 100, ?)'
    )
      .bind(adminUserId, normalizedAdmin, localPart, effectiveDomain, 'Primary', 'active', now)
      .run();
  }

  if (adminRoleRow?.id) {
    await env.DB.prepare("UPDATE users SET role_id = ? WHERE role = 'admin' AND role_id IS NULL")
      .bind(adminRoleRow.id)
      .run();
  }
  if (memberRoleRow?.id) {
    await env.DB.prepare("UPDATE users SET role_id = ? WHERE role != 'admin' AND role_id IS NULL")
      .bind(memberRoleRow.id)
      .run();
  }

  return;

  const emailCount = await env.DB.prepare('SELECT COUNT(*) as total FROM emails').first<{ total: number }>();
  if ((emailCount?.total ?? 0) === 0 && adminUserId) {
    const primaryAlias = await env.DB.prepare('SELECT id, address FROM aliases WHERE user_id = ? ORDER BY is_primary DESC, id ASC LIMIT 1')
      .bind(adminUserId)
      .first<{ id: number; address: string }>();

    if (!primaryAlias) return;

    const nowMs = Date.now();
    const demoTime1 = new Date(nowMs - 1000 * 60 * 14).toISOString();
    const demoTime2 = new Date(nowMs - 1000 * 60 * 48).toISOString();
    const trashTime = new Date(nowMs - 1000 * 60 * 95).toISOString();
    const deletedAt = new Date(nowMs - 1000 * 60 * 20).toISOString();

    const secondaryAliasAddress = `github.${effectiveDomain.split('.')[0]}@${effectiveDomain}`;
    const secInsert = await env.DB.prepare(
      'INSERT OR IGNORE INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 10, ?)'
    )
      .bind(
        adminUserId,
        secondaryAliasAddress,
        `github.${effectiveDomain.split('.')[0]}`,
        effectiveDomain,
        'Dev Signup',
        'active',
        demoTime2
      )
      .run();
    const secondaryAlias = secInsert.meta.last_row_id
      ? { id: Number(secInsert.meta.last_row_id), address: secondaryAliasAddress }
      : primaryAlias;

    const welcomeSubject = 'Your StarryMail security verification code: 628194';
    const welcomeText = 'Welcome to StarryMail. Your verification code is 628194. It expires in 10 minutes.';
    const welcomeHtml =
      '<div style="font-family: Inter, sans-serif; line-height: 1.6;"><p>Welcome to <strong>StarryMail</strong>.</p><p>Your verification code is <strong>628194</strong>. Click copy directly from the triage stream or reply inline below.</p></div>';

    await env.DB.prepare(
      `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_name, from_address, to_json, cc_json, bcc_json, subject, snippet, text_body, html_body, otp_code, is_read, is_starred, is_draft, status, created_at)
       VALUES (?, ?, ?, ?, 'inbound', ?, ?, ?, '[]', '[]', ?, ?, ?, ?, ?, 0, 1, 0, 'received', ?)`
    )
      .bind(
        adminUserId,
        primaryAlias.id,
        primaryAlias.address,
        normalizeThreadKey(welcomeSubject),
        'StarryMail Security',
        'security@starrymail.dev',
        JSON.stringify([{ address: primaryAlias.address }]),
        welcomeSubject,
        buildSnippet(welcomeText, welcomeHtml),
        welcomeText,
        welcomeHtml,
        extractOtpCode(welcomeSubject, welcomeText, welcomeHtml),
        demoTime1
      )
      .run();

    const sentSubject = 'Welcome onboard — Brevo Transactional Relay Ready';
    const sentText = 'Your outbound email test was accepted and delivered through Brevo v3 API.';
    const sentHtml = '<p>Your outbound email test was accepted and delivered through <strong>Brevo v3 API</strong>.</p>';
    const sentInsert = await env.DB.prepare(
      `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_name, from_address, to_json, cc_json, bcc_json, subject, snippet, text_body, html_body, otp_code, is_read, is_starred, is_draft, status, brevo_message_id, provider_detail, created_at)
       VALUES (?, ?, ?, ?, 'outbound', ?, ?, ?, '[]', '[]', ?, ?, ?, ?, NULL, 1, 0, 0, 'delivered', ?, 'Delivered to recipient MTA', ?)`
    )
      .bind(
        adminUserId,
        secondaryAlias.id,
        secondaryAlias.address,
        normalizeThreadKey(sentSubject),
        'Admin',
        secondaryAlias.address,
        JSON.stringify([{ address: 'ops@partner.dev' }]),
        sentSubject,
        buildSnippet(sentText, sentHtml),
        sentText,
        sentHtml,
        'demo-brevo-msg-1001@smtp-relay.mailin.fr',
        demoTime2
      )
      .run();

    const sentEmailId = Number(sentInsert.meta.last_row_id);
    await env.DB.prepare('INSERT INTO email_events (email_id, event_type, detail, occurred_at) VALUES (?, ?, ?, ?)')
      .bind(sentEmailId, 'sent', 'Accepted by Brevo SMTP Relay', demoTime2)
      .run();
    await env.DB.prepare('INSERT INTO email_events (email_id, event_type, detail, occurred_at) VALUES (?, ?, ?, ?)')
      .bind(sentEmailId, 'delivered', '250 2.0.0 OK — Delivered to mailbox', new Date(nowMs - 1000 * 60 * 47).toISOString())
      .run();

    const trashSubject = 'Archived Notification (Recoverable in Trash)';
    const trashText = 'This soft-deleted message can be restored back to your inbox anytime within 30 days.';
    const trashHtml = '<p>This soft-deleted message can be restored back to your inbox anytime within <strong>30 days</strong>.</p>';
    await env.DB.prepare(
      `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_name, from_address, to_json, cc_json, bcc_json, subject, snippet, text_body, html_body, otp_code, is_read, is_starred, is_draft, status, deleted_at, created_at)
       VALUES (?, ?, ?, ?, 'inbound', ?, ?, ?, '[]', '[]', ?, ?, ?, ?, NULL, 1, 0, 0, 'received', ?, ?)`
    )
      .bind(
        adminUserId,
        primaryAlias.id,
        primaryAlias.address,
        normalizeThreadKey(trashSubject),
        'GitHub Notifications',
        'noreply@github.com',
        JSON.stringify([{ address: primaryAlias.address }]),
        trashSubject,
        buildSnippet(trashText, trashHtml),
        trashText,
        trashHtml,
        deletedAt,
        trashTime
      )
      .run();
  }
}
