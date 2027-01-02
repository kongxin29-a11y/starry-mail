import type { EmailRecord } from '@starry-mail/shared';
import { getJwtSecret, HttpError, type Env } from '../env.ts';
import { signJwt, verifyJwt } from '../lib/crypto.ts';
import { createAdminUser } from './admin.ts';
import { loginUser } from './auth.ts';
import { mapEmailRow } from './message.ts';

export async function generatePublicApiToken(
  env: Env,
  input: { email: string; password: string }
): Promise<{ token: string; expiresInSeconds: number }> {
  const { user } = await loginUser(env, input);
  const row = await env.DB.prepare('SELECT token_version FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ token_version: number }>();
  const tv = Number(row?.token_version ?? 1);
  const ttl = 7 * 86400;
  const token = await signJwt(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tv
    },
    getJwtSecret(env),
    ttl
  );
  return { token, expiresInSeconds: ttl };
}

export type ApiKeyScope = 'email:read' | 'otp:read' | 'user:write';

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function parseApiKeyScopes(raw: string | null | undefined): ApiKeyScope[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed.filter((s): s is ApiKeyScope => typeof s === 'string')) : [];
  } catch {
    return [];
  }
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function createApiKey(
  db: D1Database,
  userId: number,
  input: { name: string; scopes: ApiKeyScope[]; expiresInDays?: number }
): Promise<{ id: string; name: string; keyPrefix: string; plainKey: string; scopes: ApiKeyScope[]; expiresAt: string | null; createdAt: string }> {
  const userRow = await db.prepare('SELECT token_version FROM users WHERE id = ?').bind(userId).first<{ token_version: number }>();
  const tokenVersion = Number(userRow?.token_version ?? 1);
  const rawBytes = crypto.getRandomValues(new Uint8Array(24));
  const randomHex = Array.from(rawBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const plainKey = `sm_live_${randomHex}`;
  const keyPrefix = plainKey.slice(0, 12);
  const keyHash = await sha256Hex(plainKey);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString()
      : null;
  const cleanScopes = Array.from(new Set(input.scopes));

  await db
    .prepare(
      'INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash, scopes, token_version, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(id, userId, input.name.trim(), keyPrefix, keyHash, JSON.stringify(cleanScopes), tokenVersion, expiresAt, createdAt)
    .run();

  return { id, name: input.name.trim(), keyPrefix, plainKey, scopes: cleanScopes, expiresAt, createdAt };
}

export async function listApiKeys(db: D1Database, userId: number) {
  const { results } = await db
    .prepare(
      'SELECT id, name, key_prefix, scopes, expires_at, last_used_at, revoked_at, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC'
    )
    .bind(userId)
    .all<{
      id: string;
      name: string;
      key_prefix: string;
      scopes: string;
      expires_at: string | null;
      last_used_at: string | null;
      revoked_at: string | null;
      created_at: string;
    }>();
  return results.map((r) => ({
    id: r.id,
    name: r.name,
    keyPrefix: r.key_prefix,
    scopes: parseApiKeyScopes(r.scopes),
    expiresAt: r.expires_at,
    lastUsedAt: r.last_used_at,
    revokedAt: r.revoked_at,
    createdAt: r.created_at
  }));
}

export async function revokeApiKey(db: D1Database, userId: number, keyId: string): Promise<void> {
  const now = new Date().toISOString();
  const res = await db
    .prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL')
    .bind(now, keyId, userId)
    .run();
  if (!res.meta.changes) {
    throw new HttpError(404, 'API Key 不存在或已吊销', 'API_KEY_NOT_FOUND');
  }
}

export async function deleteApiKey(db: D1Database, userId: number, keyId: string): Promise<void> {
  const res = await db
    .prepare('DELETE FROM api_keys WHERE id = ? AND user_id = ?')
    .bind(keyId, userId)
    .run();
  if (!res.meta.changes) {
    throw new HttpError(404, 'API Key 不存在或无权删除', 'API_KEY_NOT_FOUND');
  }
}

async function verifyPublicToken(env: Env, token: string, requiredScope?: ApiKeyScope) {
  if (token.startsWith('sm_live_')) {
    const keyHash = await sha256Hex(token);
    const keyRow = await env.DB.prepare(
      'SELECT id, user_id, scopes, token_version, expires_at, revoked_at, last_used_at FROM api_keys WHERE key_hash = ?'
    )
      .bind(keyHash)
      .first<{
        id: string;
        user_id: number;
        scopes: string;
        token_version?: number;
        expires_at: string | null;
        revoked_at: string | null;
        last_used_at: string | null;
      }>();
    if (!keyRow || keyRow.revoked_at) {
      throw new HttpError(401, 'API Key 无效或已吊销', 'INVALID_API_KEY');
    }
    if (keyRow.expires_at && new Date(keyRow.expires_at).getTime() <= Date.now()) {
      throw new HttpError(401, 'API Key 已过期', 'API_KEY_EXPIRED');
    }
    const scopes = parseApiKeyScopes(keyRow.scopes);
    if (requiredScope && !scopes.includes(requiredScope)) {
      throw new HttpError(403, `API Key 缺少权限：${requiredScope}`, 'API_KEY_SCOPE_DENIED');
    }
    const userRow = await env.DB.prepare('SELECT email, status, role, token_version FROM users WHERE id = ?')
      .bind(keyRow.user_id)
      .first<{ email: string; status: string; role: 'admin' | 'member'; token_version: number }>();
    if (!userRow || userRow.status !== 'active') {
      throw new HttpError(401, 'API Key 所属账号已停用', 'INVALID_API_KEY');
    }
    if (Number(keyRow.token_version || 0) > 0 && Number(keyRow.token_version) !== Number(userRow.token_version)) {
      throw new HttpError(401, 'API Key 已随会话重置失效，请重新签发', 'INVALID_API_KEY');
    }
    // Throttle last_used_at writes to at most once every 5 minutes per key
    const lastUsedMs = keyRow.last_used_at ? new Date(keyRow.last_used_at).getTime() : 0;
    if (!Number.isFinite(lastUsedMs) || Date.now() - lastUsedMs > 5 * 60_000) {
      await env.DB.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), keyRow.id)
        .run();
    }
    return { sub: keyRow.user_id, email: userRow.email, role: userRow.role, tv: Number(userRow.token_version) };
  }

  const payload = await verifyJwt(token, getJwtSecret(env));
  if (!payload) {
    throw new HttpError(401, '无效或已过期的开放 API Token', 'INVALID_PUBLIC_TOKEN');
  }
  const userRow = await env.DB.prepare('SELECT status, token_version, role FROM users WHERE id = ?')
    .bind(payload.sub)
    .first<{ status: string; token_version: number; role: 'admin' | 'member' }>();
  if (!userRow || userRow.status !== 'active' || Number(userRow.token_version) !== payload.tv) {
    throw new HttpError(401, '开放 API Token 已失效或账号已停用', 'INVALID_PUBLIC_TOKEN');
  }
  return { ...payload, role: userRow.role };
}

export async function queryPublicEmailList(
  env: Env,
  input: {
    token: string;
    toAddress?: string;
    fromAddress?: string;
    subject?: string;
    limit?: number;
    includeBody?: boolean;
  }
): Promise<EmailRecord[]> {
  const payload = await verifyPublicToken(env, input.token, 'email:read');
  const conditions: string[] = ['deleted_at IS NULL', 'is_draft = 0', 'is_spam = 0'];
  const params: unknown[] = [];

  if (payload.role !== 'admin') {
    conditions.push('user_id = ?');
    params.push(payload.sub);
  }
  if (input.toAddress?.trim()) {
    conditions.push("LOWER(alias_address) LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLikePattern(input.toAddress.trim().toLowerCase())}%`);
  }
  if (input.fromAddress?.trim()) {
    conditions.push("LOWER(from_address) LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLikePattern(input.fromAddress.trim().toLowerCase())}%`);
  }
  if (input.subject?.trim()) {
    conditions.push("LOWER(subject) LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLikePattern(input.subject.trim().toLowerCase())}%`);
  }

  const limit = Math.min(100, Math.max(1, input.limit || 20));
  const includeBody = input.includeBody !== false;
  const columns = includeBody
    ? '*'
    : `id, user_id, alias_id, alias_address, thread_key, direction, from_name, from_address, to_json, cc_json, bcc_json, subject, snippet, '' AS text_body, '' AS html_body, otp_code, is_read, is_starred, is_draft, COALESCE(is_spam, 0) AS is_spam, status, brevo_message_id, provider_detail, attachments_json, translation_json, message_id, in_reply_to, references_header, deleted_at, created_at`;
  const { results } = await env.DB.prepare(
    `SELECT ${columns} FROM emails WHERE ${conditions.join(' AND ')} ORDER BY id DESC LIMIT ?`
  )
    .bind(...params, limit)
    .all<any>();

  return results.map((row) => mapEmailRow(row));
}

export async function queryPublicEmailDetail(
  env: Env,
  input: { token: string; id: number }
): Promise<EmailRecord> {
  const payload = await verifyPublicToken(env, input.token, 'email:read');
  const row = await env.DB.prepare(
    payload.role === 'admin'
      ? 'SELECT * FROM emails WHERE id = ? AND deleted_at IS NULL AND is_draft = 0 AND COALESCE(is_spam, 0) = 0'
      : 'SELECT * FROM emails WHERE id = ? AND user_id = ? AND deleted_at IS NULL AND is_draft = 0 AND COALESCE(is_spam, 0) = 0'
  )
    .bind(...(payload.role === 'admin' ? [input.id] : [input.id, payload.sub]))
    .first<any>();
  if (!row) {
    throw new HttpError(404, '邮件不存在或无权访问', 'EMAIL_NOT_FOUND');
  }
  return mapEmailRow(row);
}

export async function queryPublicLatestOtp(
  env: Env,
  input: { token: string; toAddress?: string; fromAddress?: string }
): Promise<{ otpCode: string | null; emailId: number | null; subject: string | null; createdAt: string | null }> {
  const payload = await verifyPublicToken(env, input.token, 'otp:read');
  const conditions: string[] = [
    'deleted_at IS NULL',
    'is_draft = 0',
    'is_spam = 0',
    "direction = 'inbound'",
    "otp_code IS NOT NULL",
    "otp_code != ''"
  ];
  const params: unknown[] = [];

  if (payload.role !== 'admin') {
    conditions.push('user_id = ?');
    params.push(payload.sub);
  }
  if (input.toAddress?.trim()) {
    conditions.push('LOWER(alias_address) = ?');
    params.push(input.toAddress.trim().toLowerCase());
  }
  if (input.fromAddress?.trim()) {
    conditions.push("LOWER(from_address) LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLikePattern(input.fromAddress.trim().toLowerCase())}%`);
  }

  const row = await env.DB.prepare(
    `SELECT id, otp_code, subject, created_at FROM emails WHERE ${conditions.join(' AND ')} ORDER BY id DESC LIMIT 1`
  )
    .bind(...params)
    .first<{ id: number; otp_code: string; subject: string; created_at: string }>();

  if (!row) {
    return { otpCode: null, emailId: null, subject: null, createdAt: null };
  }
  return {
    otpCode: row.otp_code,
    emailId: row.id,
    subject: row.subject,
    createdAt: row.created_at
  };
}

export async function createPublicUser(
  env: Env,
  input: { token: string; localPart: string; domain: string; password: string; name?: string }
) {
  const payload = await verifyPublicToken(env, input.token, 'user:write');
  if (payload.role !== 'admin') {
    throw new HttpError(403, '仅管理员 Token 可通过开放 API 创建用户', 'FORBIDDEN');
  }
  return createAdminUser(env.DB, {
    localPart: input.localPart,
    domain: input.domain,
    password: input.password,
    name: input.name
  });
}
