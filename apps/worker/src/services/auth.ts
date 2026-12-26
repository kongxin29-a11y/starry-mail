import type { UserSummary } from '@starry-mail/shared';
import { normalizeEmailAddress } from '@starry-mail/shared';
import { getJwtSecret, HttpError, type Env } from '../env.ts';
import { chunk } from '../lib/db-utils.ts';
import { hashPassword, signJwt, verifyPassword } from '../lib/crypto.ts';
import { verifyTotpCode } from '../lib/totp.ts';
import { deleteEmailAttachments } from './attachments.ts';
import { ensureSeeded } from '../db/seed.ts';
import { getDefaultRoleGroup, resolveUserEffectiveRole, userHasPermission } from './rbac.ts';
import { getConfiguredDomains, getReservedPrefixes, getSettingsMap } from './settings-repo.ts';

import { mapRoleGroupRow, type RoleGroupRow } from './settings-repo.ts';

interface UserRow {
  id: number;
  email: string;
  name: string;
  avatar_url?: string;
  signature?: string;
  password_hash: string;
  role: 'admin' | 'member';
  role_id: number | null;
  status: 'active' | 'disabled';
  token_version: number;
  created_at: string;
}

interface UserWithRoleRow extends UserRow {
  rg_id: number | null;
  rg_name: string | null;
  rg_description: string | null;
  rg_is_default: number | null;
  rg_is_system: number | null;
  rg_permissions_json: string | null;
  rg_max_aliases: number | null;
  rg_send_mode: RoleGroupRow['send_mode'] | null;
  rg_send_limit: number | null;
  rg_avail_domains_json: string | null;
  rg_ban_patterns_json: string | null;
  rg_sort_order: number | null;
  rg_created_at: string | null;
}

const USER_WITH_ROLE_SELECT = `SELECT u.*,
  rg.id AS rg_id,
  rg.name AS rg_name,
  rg.description AS rg_description,
  rg.is_default AS rg_is_default,
  rg.is_system AS rg_is_system,
  rg.permissions_json AS rg_permissions_json,
  rg.max_aliases AS rg_max_aliases,
  rg.send_mode AS rg_send_mode,
  rg.send_limit AS rg_send_limit,
  rg.avail_domains_json AS rg_avail_domains_json,
  rg.ban_patterns_json AS rg_ban_patterns_json,
  rg.sort_order AS rg_sort_order,
  rg.created_at AS rg_created_at
FROM users u
LEFT JOIN role_groups rg ON rg.id = u.role_id`;

async function toUserSummary(db: D1Database, row: UserRow | UserWithRoleRow): Promise<UserSummary> {
  const joined = row as UserWithRoleRow;
  const effectiveRole =
    joined.rg_id != null
      ? mapRoleGroupRow({
          id: joined.rg_id,
          name: joined.rg_name || '',
          description: joined.rg_description || '',
          is_default: joined.rg_is_default ?? 0,
          is_system: joined.rg_is_system ?? 0,
          permissions_json: joined.rg_permissions_json || '[]',
          max_aliases: joined.rg_max_aliases ?? 0,
          send_mode: joined.rg_send_mode || 'unlimited',
          send_limit: joined.rg_send_limit ?? 0,
          avail_domains_json: joined.rg_avail_domains_json || '[]',
          ban_patterns_json: joined.rg_ban_patterns_json || '[]',
          sort_order: joined.rg_sort_order ?? 10,
          created_at: joined.rg_created_at || row.created_at
        })
      : await resolveUserEffectiveRole(db, row.role, row.role_id);
  const resolvedRole =
    row.role === 'admin' || effectiveRole.permissions.includes('admin:console') ? 'admin' : 'member';
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatar_url || '',
    signature: row.signature || '',
    role: resolvedRole,
    roleId: row.role_id ?? effectiveRole.id,
    roleGroupName: effectiveRole.name,
    effectiveRole,
    status: row.status,
    createdAt: row.created_at
  };
}

export async function loginUser(
  env: Env,
  input: { email: string; password: string; totpCode?: string }
): Promise<{ token: string; user: UserSummary; recoveryCode?: string }> {
  await ensureSeeded(env);
  const email = normalizeEmailAddress(input.email);
  const row = await env.DB.prepare(`${USER_WITH_ROLE_SELECT} WHERE u.email = ? LIMIT 1`)
    .bind(email)
    .first<UserWithRoleRow>();
  if (!row) {
    throw new HttpError(401, '邮箱或密码错误', 'INVALID_CREDENTIALS');
  }
  if (row.status !== 'active') {
    throw new HttpError(403, '该账号已被停用', 'ACCOUNT_DISABLED');
  }

  const valid = await verifyPassword(input.password, row.password_hash);
  if (!valid) {
    throw new HttpError(401, '邮箱或密码错误', 'INVALID_CREDENTIALS');
  }
  const totpRow = await env.DB.prepare('SELECT totp_enabled, totp_secret FROM users WHERE id = ?')
    .bind(row.id)
    .first<{ totp_enabled: number; totp_secret: string }>();
  if (totpRow?.totp_enabled === 1 && totpRow.totp_secret) {
    if (!input.totpCode?.trim()) {
      throw new HttpError(401, '请输入两步验证动态码', 'TOTP_REQUIRED');
    }
    const validTotp = await verifyTotpCode(totpRow.totp_secret, input.totpCode.trim());
    if (!validTotp) {
      throw new HttpError(401, '两步验证动态码错误', 'TOTP_INVALID');
    }
  }

  const token = await signJwt(
    {
      sub: row.id,
      email: row.email,
      role: row.role,
      tv: row.token_version
    },
    getJwtSecret(env)
  );

  return { token, user: await toUserSummary(env.DB, row) };
}

export async function registerUser(
  env: Env,
  input: { localPart: string; domain: string; password: string; name?: string; inviteCode?: string }
): Promise<{ token: string; user: UserSummary; recoveryCode?: string }> {
  await ensureSeeded(env);
  const settings = await getSettingsMap(env.DB);
  if (settings.allow_register === 'false') {
    throw new HttpError(403, '系统当前未开放自主注册', 'REGISTER_DISABLED');
  }

  const localPart = input.localPart.trim().toLowerCase();
  const domain = input.domain.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._+-]{0,62}$/.test(localPart)) {
    throw new HttpError(400, '邮箱前缀格式无效', 'INVALID_PREFIX');
  }
  const minPrefix = Math.min(32, Math.max(1, Number.parseInt(settings.min_email_prefix || '1', 10) || 1));
  if (localPart.length < minPrefix) {
    throw new HttpError(400, `邮箱前缀长度不能少于 ${minPrefix} 个字符`, 'PREFIX_TOO_SHORT');
  }

  const reserved = await getReservedPrefixes(env.DB);
  if (reserved.includes(localPart)) {
    throw new HttpError(400, '该邮箱前缀为系统保留字，请更换', 'RESERVED_PREFIX');
  }

  const domains = await getConfiguredDomains(env.DB);
  if (!domains.includes(domain)) {
    throw new HttpError(400, '所选域名不在允许列表中', 'DOMAIN_NOT_ALLOWED');
  }

  const fullEmail = `${localPart}@${domain}`;
  const existingUser = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(fullEmail).first();
  const existingAlias = await env.DB.prepare('SELECT id FROM aliases WHERE address = ?').bind(fullEmail).first();
  if (existingUser || existingAlias) {
    throw new HttpError(409, '该邮箱地址已被占用', 'EMAIL_EXISTS');
  }

  let matchedInviteId: number | null = null;
  let assignedRoleId: number | null = null;
  const codeInput = (input.inviteCode || '').trim();

  if (settings.require_invite_code === 'true' || codeInput) {
    if (!codeInput) {
      throw new HttpError(400, '需要填写注册邀请码', 'INVITE_REQUIRED');
    }
    const invite = await env.DB.prepare(
      'SELECT id, role_id, max_uses, used_count, expires_at FROM invite_codes WHERE code = ?'
    )
      .bind(codeInput)
      .first<{ id: number; role_id: number | null; max_uses: number; used_count: number; expires_at: string | null }>();

    if (!invite) {
      throw new HttpError(400, '邀请码无效', 'INVITE_INVALID');
    }
    if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
      throw new HttpError(400, '邀请码已过期', 'INVITE_EXPIRED');
    }
    if (invite.used_count >= invite.max_uses) {
      throw new HttpError(400, '邀请码使用次数已用尽', 'INVITE_EXHAUSTED');
    }
    matchedInviteId = invite.id;
    assignedRoleId = invite.role_id ?? null;
  }

  const defaultRoleGroup = await getDefaultRoleGroup(env.DB);
  const targetRoleId = assignedRoleId ?? defaultRoleGroup?.id ?? null;
  const effectiveRoleGroup = await resolveUserEffectiveRole(env.DB, 'member', targetRoleId);
  if (effectiveRoleGroup.permissions.includes('admin:console')) {
    throw new HttpError(403, '注册码或默认角色组不允许授予管理员权限', 'ADMIN_ROLE_FORBIDDEN');
  }
  const effectiveUserRole = 'member' as const;

  if (
    effectiveRoleGroup.availDomains.length > 0 &&
    !effectiveRoleGroup.availDomains.includes(domain)
  ) {
    throw new HttpError(403, '该注册身份或注册码无权使用此域名注册', 'DOMAIN_NOT_ALLOWED');
  }

  const now = new Date().toISOString();
  const passwordHash = await hashPassword(input.password);
  const displayName = (input.name || localPart).trim();

  if (matchedInviteId !== null) {
    const claim = await env.DB.prepare(
      'UPDATE invite_codes SET used_count = used_count + 1 WHERE id = ? AND used_count < max_uses AND (expires_at IS NULL OR expires_at > ?)'
    )
      .bind(matchedInviteId, now)
      .run();
    if (Number(claim.meta.changes || 0) !== 1) {
      throw new HttpError(400, '邀请码已过期或使用次数已用尽', 'INVITE_EXHAUSTED');
    }
  }

  const rawBytes = crypto.getRandomValues(new Uint8Array(6));
  const hex = Array.from(rawBytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const recoveryCode = `SR-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
  const recDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(recoveryCode));
  const recoveryCodeHash = Array.from(new Uint8Array(recDigest)).map((b) => b.toString(16).padStart(2, '0')).join('');

  const userRes = await env.DB.prepare(
    'INSERT INTO users (email, name, password_hash, role, role_id, status, token_version, recovery_code_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)'
  )
    .bind(fullEmail, displayName, passwordHash, effectiveUserRole, targetRoleId, 'active', recoveryCodeHash, now)
    .run();

  const userId = Number(userRes.meta.last_row_id);
  if (matchedInviteId !== null) {
    await env.DB.prepare(
      'INSERT INTO invite_usages (invite_id, user_id, user_email, used_at) VALUES (?, ?, ?, ?)'
    )
      .bind(matchedInviteId, userId, fullEmail, now)
      .run();
  }
  await env.DB.prepare(
    'INSERT INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, 100, ?)'
  )
    .bind(userId, fullEmail, localPart, domain, 'Primary', 'active', now)
    .run();

  const created = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!created) {
    throw new HttpError(500, '注册失败，请重试', 'REGISTER_FAILED');
  }

  const token = await signJwt(
    {
      sub: created.id,
      email: created.email,
      role: created.role,
      tv: created.token_version
    },
    getJwtSecret(env)
  );

  return { token, user: await toUserSummary(env.DB, created), recoveryCode };
}

export async function getUserById(db: D1Database, userId: number): Promise<UserSummary | null> {
  const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  return row ? toUserSummary(db, row) : null;
}

export async function verifySessionUser(db: D1Database, userId: number, tokenVersion: number): Promise<UserSummary> {
  const row = await db
    .prepare(`${USER_WITH_ROLE_SELECT} WHERE u.id = ? LIMIT 1`)
    .bind(userId)
    .first<UserWithRoleRow>();
  if (!row || row.status !== 'active' || row.token_version !== tokenVersion) {
    throw new HttpError(401, '登录状态已失效，请重新登录', 'UNAUTHORIZED');
  }
  return toUserSummary(db, row);
}

export async function updateUserProfile(
  env: Env,
  userId: number,
  input: { name?: string; avatarUrl?: string; signature?: string; currentPassword?: string; newPassword?: string }
): Promise<{ user: UserSummary; token?: string }> {
  const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!row) {
    throw new HttpError(404, '用户不存在', 'NOT_FOUND');
  }

  if (input.name !== undefined || input.avatarUrl !== undefined || input.signature !== undefined) {
    const nextName = input.name !== undefined ? input.name.trim() : row.name;
    const nextAvatar = input.avatarUrl !== undefined ? input.avatarUrl.slice(0, 65536) : row.avatar_url || '';
    const nextSig = input.signature !== undefined ? input.signature.slice(0, 2000) : row.signature || '';
    await env.DB.prepare('UPDATE users SET name = ?, avatar_url = ?, signature = ? WHERE id = ?')
      .bind(nextName, nextAvatar, nextSig, userId)
      .run();
  }

  let nextToken: string | undefined;
  if (input.newPassword) {
    if (!input.currentPassword || !(await verifyPassword(input.currentPassword, row.password_hash))) {
      throw new HttpError(400, '当前密码校验失败', 'INVALID_PASSWORD');
    }
    const nextHash = await hashPassword(input.newPassword);
    await env.DB.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
      .bind(nextHash, userId)
      .run();
    const updatedForToken = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
    if (updatedForToken) {
      nextToken = await signJwt(
        {
          sub: updatedForToken.id,
          email: updatedForToken.email,
          role: updatedForToken.role,
          tv: updatedForToken.token_version
        },
        getJwtSecret(env)
      );
    }
  }

  const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!updated) throw new HttpError(404, '用户不存在', 'NOT_FOUND');
  return { user: await toUserSummary(env.DB, updated), token: nextToken };
}

export async function invalidateAllSessions(db: D1Database, userId: number): Promise<void> {
  await db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').bind(userId).run();
}

export async function deleteSelfAccount(dbOrEnv: D1Database | Env, userId: number, password: string): Promise<void> {
  const env: Env = 'DB' in dbOrEnv ? dbOrEnv : { DB: dbOrEnv };
  const db = env.DB;
  const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!row) throw new HttpError(404, '用户不存在', 'NOT_FOUND');
  if (row.role === 'admin') {
    throw new HttpError(400, '系统管理员不可自助注销，避免站内失去管理入口', 'ADMIN_SELF_DELETE_FORBIDDEN');
  }
  const effectiveRole = await resolveUserEffectiveRole(db, row.role, row.role_id);
  if (!userHasPermission(row.role, effectiveRole, 'user:delete')) {
    throw new HttpError(403, '当前身份组未开启账户自助注销权限', 'USER_SELF_DELETE_FORBIDDEN');
  }
  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) {
    throw new HttpError(400, '密码校验失败', 'INVALID_PASSWORD');
  }

  const { results: emailIds } = await db
    .prepare('SELECT id FROM emails WHERE user_id = ?')
    .bind(userId)
    .all<{ id: number }>();
  const ids = emailIds.map((e) => e.id);
  if (ids.length > 0) {
    await deleteEmailAttachments(env, ids);
    for (const part of chunk(ids, 80)) {
      const placeholders = part.map(() => '?').join(',');
      await db
        .prepare(`DELETE FROM email_events WHERE email_id IN (${placeholders})`)
        .bind(...part)
        .run();
    }
  }
  await db.prepare('DELETE FROM mail_rules WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM reply_templates WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM invite_usages WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM emails WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM aliases WHERE user_id = ?').bind(userId).run();
  await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();
}
