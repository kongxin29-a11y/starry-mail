import { splitAddressParts } from '@starry-mail/shared';
import { getSettingsKekCandidates, HttpError, type Env } from '../env.ts';
import { encryptSettingValue, hashPassword } from '../lib/crypto.ts';
import { ensureSchema } from './schema.ts';

const seedPromises = new WeakMap<object, Promise<void>>();

export async function ensureSeeded(env: Env): Promise<void> {
  const existing = seedPromises.get(env.DB);
  if (existing) return existing;

  const task = (async () => {
    try {
      // Fast path: on an already-seeded production DB, skip 35+ schema/seed queries with 1 single read
      const fastCheck = await env.DB.prepare(
        "SELECT value FROM system_settings WHERE key = 'schema_v8_migrated' LIMIT 1"
      )
        .first<{ value: string }>()
        .catch(() => null);
      if (fastCheck?.value === 'true') {
        return;
      }

      await ensureSchema(env.DB);
      await runSeed(env);
      await setSettingIfAbsent(env.DB, 'schema_v8_migrated', 'true');
    } catch (error) {
      seedPromises.delete(env.DB);
      console.error('ensureSeeded failed:', error instanceof Error ? `${error.name}: ${error.message}` : String(error));
      throw error;
    }
  })();

  seedPromises.set(env.DB, task);
  return task;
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
  await setSettingIfAbsent(env.DB, 'auto_translate', 'false');
  await setSettingIfAbsent(env.DB, 'default_theme', 'light');
  await setSettingIfAbsent(env.DB, 'default_lang', 'zh');
  await setSettingIfAbsent(env.DB, 'notice_enabled', 'true');
  await setSettingIfAbsent(env.DB, 'notice_title', '欢迎使用 StarryMail');
  await setSettingIfAbsent(
    env.DB,
    'notice_content',
    '本项目仅供学习交流，禁止用于违法业务\n请遵守当地法规，作者不承担任何法律责任'
  );
  await setSettingIfAbsent(env.DB, 'domains_json', JSON.stringify(domains.length ? domains : ['example.com']));
  const rawBrevoKeysJson = JSON.stringify(env.BREVO_API_KEY ? [env.BREVO_API_KEY] : []);
  const seedKek = getSettingsKekCandidates(env)[0] || '';
  const initialBrevoKeysValue =
    env.BREVO_API_KEY && seedKek
      ? await encryptSettingValue(rawBrevoKeysJson, seedKek, 'brevo_api_keys_json')
      : rawBrevoKeysJson;
  await setSettingIfAbsent(env.DB, 'brevo_api_keys_json', initialBrevoKeysValue);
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
    const initialPassword = env.ADMIN_PASSWORD?.trim();
    if (!initialPassword) {
      throw new HttpError(500, '服务端未配置 ADMIN_PASSWORD 环境变量', 'CONFIG_MISSING');
    }
    const now = new Date().toISOString();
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
}
