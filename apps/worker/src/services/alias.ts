import type { AliasItem, AliasStatus } from '@relay-mail/shared';
import { generateRandomPrefix } from '@relay-mail/shared';
import { HttpError } from '../env.ts';
import { resolveEffectiveRoleByUserId, userHasPermission } from './rbac.ts';
import { getConfiguredDomains, getReservedPrefixes, getSettingsMap } from './settings-repo.ts';

interface AliasDbRow {
  id: number;
  user_id: number;
  address: string;
  local_part: string;
  domain: string;
  label: string;
  status: AliasStatus;
  is_primary: number;
  pinned_order: number;
  unread_count: number;
  last_received_at: string | null;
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
    status: row.status,
    isPrimary: row.is_primary === 1,
    pinnedOrder: row.pinned_order,
    unreadCount: Number(row.unread_count || 0),
    lastReceivedAt: row.last_received_at || null,
    createdAt: row.created_at
  };
}

export async function listUserAliases(db: D1Database, userId: number): Promise<AliasItem[]> {
  const { results } = await db
    .prepare(
      `SELECT a.*,
              (SELECT COUNT(*) FROM emails e WHERE e.alias_id = a.id AND e.deleted_at IS NULL AND e.is_draft = 0 AND e.is_read = 0) AS unread_count,
              (SELECT MAX(e.created_at) FROM emails e WHERE e.alias_id = a.id AND e.deleted_at IS NULL AND e.is_draft = 0) AS last_received_at
       FROM aliases a
       WHERE a.user_id = ?
       ORDER BY a.is_primary DESC, a.pinned_order DESC, a.id DESC`
    )
    .bind(userId)
    .all<AliasDbRow>();

  return results.map(mapAliasRow);
}

export async function mintAlias(
  db: D1Database,
  userId: number,
  input: { localPart?: string; domain?: string; label?: string }
): Promise<AliasItem> {
  const { role, roleGroup } = await resolveEffectiveRoleByUserId(db, userId);
  const settings = await getSettingsMap(db);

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

  const domains = await getConfiguredDomains(db);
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
  let localPart = (input.localPart || '').trim().toLowerCase();
  if (!localPart) {
    // Generate unique prefix on the fly
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = generateRandomPrefix(Math.max(9, minPrefix));
      const exists = await db
        .prepare('SELECT id FROM aliases WHERE address = ?')
        .bind(`${candidate}@${chosenDomain}`)
        .first();
      if (!exists) {
        localPart = candidate;
        break;
      }
    }
    if (!localPart) {
      localPart = `${generateRandomPrefix(Math.max(8, minPrefix))}.${Date.now().toString(36).slice(-3)}`;
    }
  } else {
    if (!/^[a-z0-9][a-z0-9._+-]{0,62}$/.test(localPart)) {
      throw new HttpError(400, '邮箱前缀仅支持小写字母、数字及 . _ + -', 'INVALID_PREFIX');
    }
    if (role !== 'admin' && localPart.length < minPrefix) {
      throw new HttpError(400, `邮箱前缀长度不能少于 ${minPrefix} 个字符`, 'PREFIX_TOO_SHORT');
    }
    if (role !== 'admin') {
      const reserved = await getReservedPrefixes(db);
      if (reserved.includes(localPart)) {
        throw new HttpError(400, '该前缀为系统保留名称，请更换', 'RESERVED_PREFIX');
      }
    }
    const exists = await db
      .prepare('SELECT id FROM aliases WHERE address = ?')
      .bind(`${localPart}@${chosenDomain}`)
      .first();
    if (exists) {
      throw new HttpError(409, '该邮箱地址已存在', 'ALIAS_EXISTS');
    }
  }

  const address = `${localPart}@${chosenDomain}`;
  const label = (input.label || '').trim().slice(0, 32);
  const now = new Date().toISOString();

  const insert = await db
    .prepare(
      'INSERT INTO aliases (user_id, address, local_part, domain, label, status, is_primary, pinned_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)'
    )
    .bind(userId, address, localPart, chosenDomain, label, 'active', now)
    .run();

  const row = await db
    .prepare('SELECT *, 0 AS unread_count, NULL AS last_received_at FROM aliases WHERE id = ?')
    .bind(Number(insert.meta.last_row_id))
    .first<AliasDbRow>();

  if (!row) {
    throw new HttpError(500, '创建邮箱失败', 'ALIAS_CREATE_FAILED');
  }
  return mapAliasRow(row);
}

export async function updateUserAlias(
  db: D1Database,
  userId: number,
  aliasId: number,
  patch: { label?: string; status?: AliasStatus; pinned?: boolean }
): Promise<AliasItem> {
  const existing = await db
    .prepare('SELECT * FROM aliases WHERE id = ? AND user_id = ?')
    .bind(aliasId, userId)
    .first<AliasDbRow>();

  if (!existing) {
    throw new HttpError(404, '邮箱地址不存在', 'ALIAS_NOT_FOUND');
  }

  const nextLabel = patch.label !== undefined ? patch.label.trim().slice(0, 32) : existing.label;
  const nextStatus = patch.status !== undefined ? patch.status : existing.status;
  let nextPinned = existing.pinned_order;
  if (patch.pinned !== undefined) {
    nextPinned = patch.pinned ? Math.max(50, Math.floor(Date.now() / 1000)) : existing.is_primary ? 100 : 0;
  }

  await db
    .prepare('UPDATE aliases SET label = ?, status = ?, pinned_order = ? WHERE id = ? AND user_id = ?')
    .bind(nextLabel, nextStatus, nextPinned, aliasId, userId)
    .run();

  const list = await listUserAliases(db, userId);
  const updated = list.find((item) => item.id === aliasId);
  if (!updated) throw new HttpError(404, '邮箱地址不存在', 'ALIAS_NOT_FOUND');
  return updated;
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
