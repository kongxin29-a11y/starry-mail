import type { AliasItem, AliasStatus, RoleGroup, UserRole } from '@starry-mail/shared';
import { generateRandomPrefix, isValidLocalPart } from '@starry-mail/shared';
import { HttpError } from '../env.ts';
import { parseJsonStringArray } from '../lib/db-utils.ts';
import { resolveEffectiveRoleByUserId, userHasPermission } from './rbac.ts';
import { getSettingsMap } from './settings-repo.ts';

interface AliasDbRow {
  id: number;
  user_id: number;
  address: string;
  local_part: string;
  domain: string;
  label: string;
  tag?: string;
  color?: string;
  status: AliasStatus;
  is_primary: number;
  pinned_order: number;
  unread_count: number;
  last_received_at: string | null;
  expires_at?: string | null;
  max_receives?: number | null;
  receive_count?: number;
  created_at: string;
}

function mapAliasRow(row: AliasDbRow): AliasItem {
  return {
    id: row.id,
    userId: row.user_id,
    address: row.address,
    localPart: row.local_part,
    domain: row.domain,
    label: row.label,
    tag: row.tag || '',
    color: row.color || '',
    status: row.status,
    isPrimary: row.is_primary === 1,
    pinnedOrder: row.pinned_order,
    unreadCount: Number(row.unread_count || 0),
    lastReceivedAt: row.last_received_at || null,
    expiresAt: row.expires_at || null,
    maxReceives: row.max_receives ?? null,
    receiveCount: Number(row.receive_count || 0),
    createdAt: row.created_at
  };
}

export async function purgeExpiredAliases(db: D1Database): Promise<number> {
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      `UPDATE aliases SET status = 'muted'
       WHERE status = 'active' AND is_primary = 0
         AND ((expires_at IS NOT NULL AND expires_at <= ?)
           OR (max_receives IS NOT NULL AND max_receives > 0 AND receive_count >= max_receives))`
    )
    .bind(now)
    .run();
  return Number(res.meta.changes || 0);
}

export async function listUserAliases(db: D1Database, userId: number): Promise<AliasItem[]> {
  const { results } = await db
    .prepare(
      `SELECT a.*,
              COALESCE(s.unread_count, 0) AS unread_count,
              s.last_received_at AS last_received_at
       FROM aliases a
       LEFT JOIN (
         SELECT alias_id,
                SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread_count,
                MAX(created_at) AS last_received_at
         FROM emails
         WHERE user_id = ? AND deleted_at IS NULL AND is_draft = 0 AND COALESCE(is_spam, 0) = 0
         GROUP BY alias_id
       ) s ON s.alias_id = a.id
       WHERE a.user_id = ?
       ORDER BY a.is_primary DESC, a.pinned_order DESC, a.id DESC`
    )
    .bind(userId, userId)
    .all<AliasDbRow>();

  return results.map(mapAliasRow);
}

function parseJsonArrayFromSettings(raw: string | undefined, fallback: string[]): string[] {
  return parseJsonStringArray(raw, fallback).map((item) => item.toLowerCase());
}

export async function mintAlias(
  db: D1Database,
  userId: number,
  input: { localPart?: string; domain?: string; label?: string },
  options?: {
    preloadedRole?: { role: UserRole; roleGroup: RoleGroup };
    preloadedSettings?: Record<string, string>;
  }
): Promise<AliasItem> {
  const [{ role, roleGroup }, settings] = await Promise.all([
    options?.preloadedRole ? Promise.resolve(options.preloadedRole) : resolveEffectiveRoleByUserId(db, userId),
    options?.preloadedSettings ? Promise.resolve(options.preloadedSettings) : getSettingsMap(db)
  ]);

  if (role !== 'admin') {
    if (settings.allow_mint_alias === 'false') {
      throw new HttpError(403, '系统当前已关闭自主派生新邮箱功能', 'MINT_DISABLED');
    }
    if (!userHasPermission(role, roleGroup, 'alias:mint')) {
      throw new HttpError(403, '当前身份组无权创建新邮箱身份', 'ALIAS_MINT_FORBIDDEN');
    }
    if (roleGroup.maxAliases > 0) {
      const cnt = await db
        .prepare('SELECT COUNT(*) AS total FROM aliases WHERE user_id = ?')
        .bind(userId)
        .first<{ total: number }>();
      if (Number(cnt?.total || 0) >= roleGroup.maxAliases) {
        throw new HttpError(403, `已达到当前身份组允许的邮箱上限（${roleGroup.maxAliases} 个）`, 'ALIAS_LIMIT_REACHED');
      }
    }
  }

  let domains = parseJsonArrayFromSettings(settings.domains_json, []);
  if (domains.length === 0) domains = ['example.com'];
  const allowedDomains =
    role !== 'admin' && roleGroup.availDomains.length > 0
      ? domains.filter((d) => roleGroup.availDomains.includes(d))
      : domains;
  if (allowedDomains.length === 0) {
    throw new HttpError(403, '当前身份组暂无可用域名', 'DOMAIN_NOT_ALLOWED');
  }

  const chosenDomain = (input.domain || allowedDomains[0]).trim().toLowerCase().replace(/^@+/, '');
  if (!domains.includes(chosenDomain) || !allowedDomains.includes(chosenDomain)) {
    throw new HttpError(400, '域名不在当前允许列表中', 'DOMAIN_NOT_ALLOWED');
  }

  const minPrefix = Math.min(32, Math.max(1, Number.parseInt(settings.min_email_prefix || '1', 10) || 1));
  const label = (input.label || '').trim().slice(0, 32);
  let localPart = (input.localPart || '').trim().toLowerCase();

  if (localPart) {
    if (!isValidLocalPart(localPart)) {
      throw new HttpError(400, '邮箱前缀仅支持小写字母、数字及 . _ -（不支持 + 或连续/末尾小数点）', 'INVALID_PREFIX');
    }
    if (role !== 'admin' && localPart.length < minPrefix) {
      throw new HttpError(400, `邮箱前缀长度不能少于 ${minPrefix} 个字符`, 'PREFIX_TOO_SHORT');
    }
    if (role !== 'admin') {
      const reserved = parseJsonArrayFromSettings(settings.reserved_prefixes_json, [
        'admin',
        'root',
        'postmaster',
        'abuse',
        'support'
      ]);
      const basePart = localPart.split('+')[0];
      if (reserved.includes(localPart) || reserved.includes(basePart)) {
        throw new HttpError(400, '该前缀为系统保留名称，请更换', 'RESERVED_PREFIX');
      }
    }

    const address = `${localPart}@${chosenDomain}`;
    const now = new Date().toISOString();
    try {
      const enforceLimit = role !== 'admin' && roleGroup.maxAliases > 0;
      const insert = enforceLimit
        ? await db
            .prepare(
              `INSERT INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at)
               SELECT ?, ?, ?, ?, ?, 'active', 0, 0, ?
               WHERE (SELECT COUNT(*) FROM aliases WHERE user_id = ?) < ?`
            )
            .bind(userId, address, localPart, chosenDomain, label, now, userId, roleGroup.maxAliases)
            .run()
        : await db
            .prepare(
              'INSERT INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)'
            )
            .bind(userId, address, localPart, chosenDomain, label, 'active', now)
            .run();

      const aliasId = Number(insert.meta.last_row_id);
      if (enforceLimit && Number(insert.meta.changes || 0) !== 1) {
        throw new HttpError(403, `已达到当前身份组允许的邮箱上限（${roleGroup.maxAliases} 个）`, 'ALIAS_LIMIT_REACHED');
      }
      if (!aliasId) {
        throw new HttpError(500, '创建邮箱失败', 'ALIAS_CREATE_FAILED');
      }
      return {
        id: aliasId,
        userId,
        address,
        localPart,
        domain: chosenDomain,
        label,
        tag: '',
        color: '',
        status: 'active',
        isPrimary: false,
        pinnedOrder: 0,
        unreadCount: 0,
        lastReceivedAt: null,
        createdAt: now
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/unique/i.test(msg)) {
        throw new HttpError(409, '该邮箱地址已存在', 'ALIAS_EXISTS');
      }
      throw err;
    }
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate =
      attempt < 5
        ? generateRandomPrefix(Math.max(9, minPrefix))
        : `${generateRandomPrefix(Math.max(8, minPrefix))}.${Date.now().toString(36).slice(-3)}`;
    const address = `${candidate}@${chosenDomain}`;
    const now = new Date().toISOString();
    try {
      const enforceLimit = role !== 'admin' && roleGroup.maxAliases > 0;
      const insert = enforceLimit
        ? await db
            .prepare(
              `INSERT INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at)
               SELECT ?, ?, ?, ?, ?, 'active', 0, 0, ?
               WHERE (SELECT COUNT(*) FROM aliases WHERE user_id = ?) < ?`
            )
            .bind(userId, address, candidate, chosenDomain, label, now, userId, roleGroup.maxAliases)
            .run()
        : await db
            .prepare(
              'INSERT INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)'
            )
            .bind(userId, address, candidate, chosenDomain, label, 'active', now)
            .run();

      if (enforceLimit && Number(insert.meta.changes || 0) !== 1) {
        throw new HttpError(403, `已达到当前身份组允许的邮箱上限（${roleGroup.maxAliases} 个）`, 'ALIAS_LIMIT_REACHED');
      }
      const aliasId = Number(insert.meta.last_row_id);
      if (aliasId) {
        return {
          id: aliasId,
          userId,
          address,
          localPart: candidate,
          domain: chosenDomain,
          label,
          tag: '',
          color: '',
          status: 'active',
          isPrimary: false,
          pinnedOrder: 0,
          unreadCount: 0,
          lastReceivedAt: null,
          createdAt: now
        };
      }
    } catch (err: unknown) {
      if (!/unique/i.test(err instanceof Error ? err.message : String(err))) {
        throw err;
      }
    }
  }

  throw new HttpError(500, '创建邮箱失败', 'ALIAS_CREATE_FAILED');
}

export async function updateUserAlias(
  db: D1Database,
  userId: number,
  aliasId: number,
  patch: { label?: string; tag?: string; color?: string; status?: AliasStatus; pinned?: boolean }
): Promise<AliasItem> {
  const existing = await db
    .prepare('SELECT * FROM aliases WHERE id = ? AND user_id = ?')
    .bind(aliasId, userId)
    .first<AliasDbRow>();

  if (!existing) {
    throw new HttpError(404, '邮箱地址不存在', 'ALIAS_NOT_FOUND');
  }

  const nextLabel = patch.label !== undefined ? patch.label.trim().slice(0, 32) : existing.label;
  const nextTag = patch.tag !== undefined ? patch.tag.trim().slice(0, 20) : existing.tag || '';
  const nextColor = patch.color !== undefined ? patch.color.trim().slice(0, 20) : existing.color || '';
  const nextStatus = patch.status !== undefined ? patch.status : existing.status;
  if (nextStatus === 'active' && existing.status !== 'active') {
    if (existing.expires_at) {
      const expMs = new Date(existing.expires_at).getTime();
      if (!Number.isFinite(expMs) || expMs <= Date.now()) {
        throw new HttpError(400, '该别名已过期，无法重新启用', 'ALIAS_EXPIRED');
      }
    }
    if (existing.max_receives && existing.max_receives > 0 && Number(existing.receive_count || 0) >= existing.max_receives) {
      throw new HttpError(400, '该别名已达到收信次数上限，无法重新启用', 'ALIAS_QUOTA_EXHAUSTED');
    }
  }
  let nextPinned = existing.pinned_order;
  if (patch.pinned !== undefined) {
    nextPinned = patch.pinned ? Math.max(50, Math.floor(Date.now() / 1000)) : existing.is_primary ? 100 : 0;
  }

  await db
    .prepare('UPDATE aliases SET label = ?, tag = ?, color = ?, status = ?, pinned_order = ? WHERE id = ? AND user_id = ?')
    .bind(nextLabel, nextTag, nextColor, nextStatus, nextPinned, aliasId, userId)
    .run();

  const updatedRow = await db
    .prepare(
      `SELECT a.*,
              COALESCE(s.unread_count, 0) AS unread_count,
              s.last_received_at AS last_received_at
       FROM aliases a
       LEFT JOIN (
         SELECT alias_id,
                SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread_count,
                MAX(created_at) AS last_received_at
         FROM emails
         WHERE user_id = ? AND alias_id = ? AND deleted_at IS NULL AND is_draft = 0 AND COALESCE(is_spam, 0) = 0
         GROUP BY alias_id
       ) s ON s.alias_id = a.id
       WHERE a.id = ? AND a.user_id = ?`
    )
    .bind(userId, aliasId, aliasId, userId)
    .first<AliasDbRow>();
  if (!updatedRow) throw new HttpError(404, '邮箱地址不存在', 'ALIAS_NOT_FOUND');
  return mapAliasRow(updatedRow);
}

export async function deleteUserAlias(db: D1Database, userId: number, aliasId: number): Promise<void> {
  const { role, roleGroup } = await resolveEffectiveRoleByUserId(db, userId);
  if (role !== 'admin' && !userHasPermission(role, roleGroup, 'alias:delete')) {
    throw new HttpError(403, '当前身份组无权删除邮箱别名', 'ALIAS_DELETE_FORBIDDEN');
  }

  const existing = await db
    .prepare('SELECT id, is_primary FROM aliases WHERE id = ? AND user_id = ?')
    .bind(aliasId, userId)
    .first<{ id: number; is_primary: number }>();

  if (!existing) {
    throw new HttpError(404, '邮箱地址不存在', 'ALIAS_NOT_FOUND');
  }
  if (existing.is_primary === 1) {
    throw new HttpError(400, '主账号邮箱不可删除', 'PRIMARY_ALIAS_PROTECTED');
  }

  await db.prepare('DELETE FROM aliases WHERE id = ? AND user_id = ?').bind(aliasId, userId).run();
}
