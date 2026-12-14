import type { EmailRecord } from '@relay-mail/shared';
import { HttpError, type Env } from '../env.ts';
import { signJwt, verifyJwt } from '../lib/crypto.ts';
import { createAdminUser } from './admin.ts';
import { loginUser } from './auth.ts';
import { mapEmailRow } from './message.ts';

export async function generatePublicApiToken(
  env: Env,
  input: { email: string; password: string }
): Promise<{ token: string; expiresInSeconds: number }> {
  const { user } = await loginUser(env, input);
  const ttl = 86400 * 7;
  const token = await signJwt(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tv: 1
    },
    env.JWT_SECRET || 'relaymail-dev-secret-change-me',
    ttl
  );
  return { token, expiresInSeconds: ttl };
}

async function verifyPublicToken(env: Env, token: string) {
  const payload = await verifyJwt(token, env.JWT_SECRET || 'relaymail-dev-secret-change-me');
  if (!payload) {
    throw new HttpError(401, '无效或已过期的开放 API Token', 'INVALID_PUBLIC_TOKEN');
  }
  return payload;
}

export async function queryPublicEmailList(
  env: Env,
  input: {
    token: string;
    toAddress?: string;
    fromAddress?: string;
    subject?: string;
    limit?: number;
  }
): Promise<EmailRecord[]> {
  const payload = await verifyPublicToken(env, input.token);
  const conditions: string[] = ['deleted_at IS NULL', 'is_draft = 0'];
  const params: unknown[] = [];

  if (payload.role !== 'admin') {
    conditions.push('user_id = ?');
    params.push(payload.sub);
  }
  if (input.toAddress?.trim()) {
    conditions.push('LOWER(alias_address) LIKE ?');
    params.push(`%${input.toAddress.trim().toLowerCase()}%`);
  }
  if (input.fromAddress?.trim()) {
    conditions.push('LOWER(from_address) LIKE ?');
    params.push(`%${input.fromAddress.trim().toLowerCase()}%`);
  }
  if (input.subject?.trim()) {
    conditions.push('LOWER(subject) LIKE ?');
    params.push(`%${input.subject.trim().toLowerCase()}%`);
  }

  const limit = Math.min(100, Math.max(1, input.limit || 20));
  const { results } = await env.DB.prepare(
    `SELECT * FROM emails WHERE ${conditions.join(' AND ')} ORDER BY id DESC LIMIT ?`
  )
    .bind(...params, limit)
    .all<any>();

  return results.map((row) => mapEmailRow(row));
}

export async function createPublicUser(
  env: Env,
  input: { token: string; localPart: string; domain: string; password: string; name?: string }
) {
  const payload = await verifyPublicToken(env, input.token);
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
