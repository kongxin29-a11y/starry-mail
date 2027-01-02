import type { PermissionKey, RoleGroup, SendQuotaMode, UserRole } from '@starry-mail/shared';
import { HttpError } from '../env.ts';
import { parseJsonStringArray } from '../lib/db-utils.ts';
import { mapRoleGroupRow, type RoleGroupRow } from './settings-repo.ts';

export function hasAdminConsolePermission(permissionsJson: string | null | undefined): boolean {
  return parseJsonStringArray(permissionsJson).includes('admin:console');
}

export const ALL_PERMISSION_KEYS: PermissionKey[] = [
  'alias:mint',
  'alias:delete',
  'email:send',
  'email:trash_restore',
  'email:permanent_delete',
  'email:translate',
  'user:delete',
  'admin:console'
];

export function buildFallbackRole(role: UserRole): RoleGroup {
  const isAdmin = role === 'admin';
  return {
    id: 0,
    name: isAdmin ? '超级管理员' : '标准成员',
    description: isAdmin ? '全站最高管理与配置权限' : '标准域邮箱读写、派生与发信权限',
    isDefault: !isAdmin,
    isSystem: true,
    permissions: isAdmin
      ? [...ALL_PERMISSION_KEYS]
      : [
          'alias:mint',
          'alias:delete',
          'email:send',
          'email:trash_restore',
          'email:permanent_delete',
          'email:translate',
          'user:delete'
        ],
    maxAliases: 0,
    sendMode: 'unlimited',
    sendLimit: 0,
    availDomains: [],
    banPatterns: [],
    sortOrder: isAdmin ? 1 : 2,
    createdAt: new Date(0).toISOString()
  };
}

export async function listRoleGroups(db: D1Database): Promise<RoleGroup[]> {
  const { results } = await db
    .prepare('SELECT * FROM role_groups ORDER BY sort_order ASC, id ASC')
    .all<RoleGroupRow>();
  return results.map(mapRoleGroupRow);
}

export async function getDefaultRoleGroup(db: D1Database): Promise<RoleGroup | null> {
  const row = await db
    .prepare('SELECT * FROM role_groups WHERE is_default = 1 ORDER BY id ASC LIMIT 1')
    .first<RoleGroupRow>();
  if (row) return mapRoleGroupRow(row);
  const firstMember = await db
    .prepare("SELECT * FROM role_groups WHERE name = '标准成员' LIMIT 1")
    .first<RoleGroupRow>();
  return firstMember ? mapRoleGroupRow(firstMember) : null;
}

export async function resolveUserEffectiveRole(
  db: D1Database,
  role: UserRole,
  roleId?: number | null
): Promise<RoleGroup> {
  if (roleId) {
    const byId = await db.prepare('SELECT * FROM role_groups WHERE id = ?').bind(roleId).first<RoleGroupRow>();
    if (byId) return mapRoleGroupRow(byId);
  }
  if (role === 'admin') {
    const adminRow = await db
      .prepare("SELECT * FROM role_groups WHERE is_system = 1 AND permissions_json LIKE '%admin:console%' ORDER BY id ASC LIMIT 1")
      .first<RoleGroupRow>();
    if (adminRow) return mapRoleGroupRow(adminRow);
  } else {
    const def = await getDefaultRoleGroup(db);
    if (def) return def;
  }
  return buildFallbackRole(role);
}

export async function resolveEffectiveRoleByUserId(db: D1Database, userId: number): Promise<{ role: UserRole; roleGroup: RoleGroup }> {
  const row = await db
    .prepare('SELECT role, role_id FROM users WHERE id = ?')
    .bind(userId)
    .first<{ role: UserRole; role_id: number | null }>();
  if (!row) {
    throw new HttpError(404, '用户不存在', 'USER_NOT_FOUND');
  }
  const roleGroup = await resolveUserEffectiveRole(db, row.role, row.role_id);
  return { role: row.role, roleGroup };
}

export function userHasPermission(role: UserRole, roleGroup: RoleGroup, key: PermissionKey): boolean {
  if (role === 'admin') return true;
  return roleGroup.permissions.includes(key);
}

export function isSenderBlockedByPatterns(fromAddress: string, patterns: string[]): boolean {
  if (!patterns.length) return false;
  const sender = fromAddress.trim().toLowerCase();
  const domain = sender.split('@')[1] || '';
  return patterns.some((raw) => {
    const p = raw.trim().toLowerCase().replace(/^@+/, '');
    if (!p) return false;
    if (p.includes('*')) {
      const escaped = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      return new RegExp(`^${escaped}$`, 'i').test(sender);
    }
    if (p.includes('@')) return sender === p;
    return domain === p || domain.endsWith(`.${p}`);
  });
}

function normalizePermissions(perms: PermissionKey[] | undefined): PermissionKey[] {
  const valid = new Set(ALL_PERMISSION_KEYS);
  return Array.from(new Set((perms || []).filter((p) => valid.has(p))));
}

function normalizeStringArray(items?: string[]): string[] {
  return Array.from(new Set((items || []).map((s) => s.trim().toLowerCase().replace(/^@+/, '')).filter(Boolean)));
}

export async function createRoleGroup(
  db: D1Database,
  input: {
    name: string;
    description?: string;
    permissions?: PermissionKey[];
    maxAliases?: number;
    sendMode?: SendQuotaMode;
    sendLimit?: number;
    availDomains?: string[];
    banPatterns?: string[];
    sortOrder?: number;
  }
): Promise<RoleGroup> {
  const name = input.name.trim().slice(0, 32);
  if (!name) throw new HttpError(400, '身份组名称不能为空', 'ROLE_NAME_EMPTY');

  const existing = await db.prepare('SELECT id FROM role_groups WHERE name = ?').bind(name).first();
  if (existing) throw new HttpError(409, '身份组名称已存在', 'ROLE_EXISTS');

  const now = new Date().toISOString();
  const permissions = normalizePermissions(input.permissions).filter((p) => p !== 'admin:console');
  const availDomains = normalizeStringArray(input.availDomains);
  const banPatterns = normalizeStringArray(input.banPatterns);
  const maxAliases = Math.max(0, Math.round(input.maxAliases ?? 0));
  const sendMode: SendQuotaMode = input.sendMode || 'unlimited';
  const sendLimit = Math.max(0, Math.round(input.sendLimit ?? 0));
  const sortOrder = Math.max(0, Math.round(input.sortOrder ?? 10));

  const insert = await db
    .prepare(
      `INSERT INTO role_groups (name, description, is_default, is_system, permissions_json, max_aliases, send_mode, send_limit, avail_domains_json, ban_patterns_json, sort_order, created_at)
       VALUES (?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      name,
      (input.description || '').trim().slice(0, 120),
      JSON.stringify(permissions),
      maxAliases,
      sendMode,
      sendLimit,
      JSON.stringify(availDomains),
      JSON.stringify(banPatterns),
      sortOrder,
      now
    )
    .run();

  const row = await db.prepare('SELECT * FROM role_groups WHERE id = ?').bind(Number(insert.meta.last_row_id)).first<RoleGroupRow>();
  if (!row) throw new HttpError(500, '创建身份组失败', 'ROLE_CREATE_FAILED');
  return mapRoleGroupRow(row);
}

export async function updateRoleGroup(
  db: D1Database,
  id: number,
  input: {
    name?: string;
    description?: string;
    permissions?: PermissionKey[];
    maxAliases?: number;
    sendMode?: SendQuotaMode;
    sendLimit?: number;
    availDomains?: string[];
    banPatterns?: string[];
    sortOrder?: number;
  }
): Promise<RoleGroup> {
  const existing = await db.prepare('SELECT * FROM role_groups WHERE id = ?').bind(id).first<RoleGroupRow>();
  if (!existing) throw new HttpError(404, '身份组不存在', 'ROLE_NOT_FOUND');

  const name = input.name !== undefined ? input.name.trim().slice(0, 32) : existing.name;
  if (!name) throw new HttpError(400, '身份组名称不能为空', 'ROLE_NAME_EMPTY');
  if (existing.is_system === 1 && name !== existing.name) {
    throw new HttpError(400, '系统内置身份组不可重命名', 'ROLE_PROTECTED');
  }

  const dup = await db.prepare('SELECT id FROM role_groups WHERE name = ? AND id != ?').bind(name, id).first();
  if (dup) throw new HttpError(409, '身份组名称已存在', 'ROLE_EXISTS');

  const isAdminRoleGroup = existing.is_system === 1 && hasAdminConsolePermission(existing.permissions_json);
  const permissions =
    input.permissions !== undefined
      ? JSON.stringify(
          isAdminRoleGroup
            ? Array.from(new Set([...normalizePermissions(input.permissions), 'admin:console']))
            : normalizePermissions(input.permissions).filter((p) => p !== 'admin:console')
        )
      : existing.permissions_json;
  const maxAliases = input.maxAliases !== undefined ? Math.max(0, Math.round(input.maxAliases)) : existing.max_aliases;
  const sendMode = input.sendMode !== undefined ? input.sendMode : existing.send_mode;
  const sendLimit = input.sendLimit !== undefined ? Math.max(0, Math.round(input.sendLimit)) : existing.send_limit;
  const availDomains =
    input.availDomains !== undefined ? JSON.stringify(normalizeStringArray(input.availDomains)) : existing.avail_domains_json;
  const banPatterns =
    input.banPatterns !== undefined ? JSON.stringify(normalizeStringArray(input.banPatterns)) : existing.ban_patterns_json;
  const sortOrder = input.sortOrder !== undefined ? Math.max(0, Math.round(input.sortOrder)) : existing.sort_order;
  const description = input.description !== undefined ? input.description.trim().slice(0, 120) : existing.description;

  await db
    .prepare(
      `UPDATE role_groups
       SET name = ?, description = ?, permissions_json = ?, max_aliases = ?, send_mode = ?, send_limit = ?, avail_domains_json = ?, ban_patterns_json = ?, sort_order = ?
       WHERE id = ?`
    )
    .bind(name, description, permissions, maxAliases, sendMode, sendLimit, availDomains, banPatterns, sortOrder, id)
    .run();

  const updated = await db.prepare('SELECT * FROM role_groups WHERE id = ?').bind(id).first<RoleGroupRow>();
  if (!updated) throw new HttpError(404, '身份组不存在', 'ROLE_NOT_FOUND');
  return mapRoleGroupRow(updated);
}

export async function setDefaultRoleGroup(db: D1Database, id: number): Promise<void> {
  const existing = await db
    .prepare('SELECT id, permissions_json FROM role_groups WHERE id = ?')
    .bind(id)
    .first<{ id: number; permissions_json: string }>();
  if (!existing) throw new HttpError(404, '身份组不存在', 'ROLE_NOT_FOUND');
  if (hasAdminConsolePermission(existing.permissions_json)) {
    throw new HttpError(400, '不可将超级管理员设为默认注册身份', 'ADMIN_DEFAULT_FORBIDDEN');
  }
  await db.batch([
    db.prepare('UPDATE role_groups SET is_default = 0'),
    db.prepare('UPDATE role_groups SET is_default = 1 WHERE id = ?').bind(id)
  ]);
}

export async function deleteRoleGroup(db: D1Database, id: number): Promise<void> {
  const existing = await db.prepare('SELECT id, is_system, is_default FROM role_groups WHERE id = ?').bind(id).first<{
    id: number;
    is_system: number;
    is_default: number;
  }>();
  if (!existing) throw new HttpError(404, '身份组不存在', 'ROLE_NOT_FOUND');
  if (existing.is_system === 1 || existing.is_default === 1) {
    throw new HttpError(400, '系统内置或默认注册身份组不可删除', 'ROLE_PROTECTED');
  }

  const def = await getDefaultRoleGroup(db);
  await db.prepare('UPDATE users SET role_id = ? WHERE role_id = ?').bind(def?.id ?? null, id).run();
  await db.prepare('UPDATE invite_codes SET role_id = NULL WHERE role_id = ?').bind(id).run();
  await db.prepare('DELETE FROM role_groups WHERE id = ?').bind(id).run();
}
