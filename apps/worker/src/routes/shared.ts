import type { Context } from 'hono';
import { z, type UserSummary } from '@starry-mail/shared';
import { HttpError, getJwtSecret, type Env } from '../env.ts';
import { ensureSeeded } from '../db/seed.ts';
import { verifyJwt } from '../lib/crypto.ts';
import { verifySessionUser } from '../services/auth.ts';
import { extractRequestAuditMeta, recordAuditLog } from '../services/extras.ts';

export type Variables = {
  user: UserSummary;
};

export type AppEnv = {
  Bindings: Env;
  Variables: Variables;
};

export type AppDeps = {
  brevoFetcher?: typeof fetch;
  translateFetcher?: typeof fetch;
  turnstileFetcher?: typeof fetch;
  notificationFetcher?: typeof fetch;
};

export function parsePositiveIntId(raw: string | undefined, message = '无效 ID'): number {
  if (!raw || !/^\d+$/.test(raw)) {
    throw new HttpError(400, message, 'INVALID_ID');
  }
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new HttpError(400, message, 'INVALID_ID');
  }
  return id;
}

export const DEFAULT_MAX_JSON_BYTES = 512 * 1024;

export async function readCappedBodyText(request: Request, maxBytes = DEFAULT_MAX_JSON_BYTES): Promise<string> {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new HttpError(413, '请求体过大', 'PAYLOAD_TOO_LARGE');
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new HttpError(413, '请求体过大', 'PAYLOAD_TOO_LARGE');
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return new TextDecoder().decode(merged);
}

export async function parseJson<S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
  maxBytes = DEFAULT_MAX_JSON_BYTES
): Promise<z.output<S>> {
  const text = await readCappedBodyText(request, maxBytes);
  let raw: unknown = null;
  try {
    raw = text ? JSON.parse(text) : null;
  } catch {
    raw = null;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message || '请求参数格式有误', 'VALIDATION_ERROR');
  }
  return parsed.data;
}

export function extractBearerToken(authHeader: string | undefined): string {
  if (!authHeader) return '';
  return /^Bearer\s+/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
}

export function isHttpsRequest(requestUrl: string, headers?: Headers): boolean {
  try {
    if (new URL(requestUrl).protocol === 'https:') return true;
  } catch {
    // ignore invalid URL
  }
  const forwardedProto = headers?.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  return forwardedProto === 'https';
}

export async function logAudit(
  c: Context<AppEnv>,
  actor: { id: number; email: string },
  action: string,
  target = '',
  detail = ''
): Promise<void> {
  const meta = extractRequestAuditMeta(c.req.raw);
  await recordAuditLog(c.env.DB, actor, action, target, meta.ip, {
    detail,
    ipLocation: meta.ipLocation,
    userAgent: meta.userAgent
  });
}

export const SESSION_COOKIE_NAME = 'starrymail_session';

export function readCookie(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

export function buildSessionCookie(requestUrl: string, token: string, maxAgeSeconds = 7 * 86400, headers?: Headers): string {
  const isHttps = isHttpsRequest(requestUrl, headers);
  const attrs = [`${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export const requireAuth =
  (adminOnly = false) =>
  async (c: Context<AppEnv>, next: () => Promise<void>) => {
    await ensureSeeded(c.env);
    const bearerToken = extractBearerToken(c.req.header('authorization'));
    const cookieToken = readCookie(c.req.header('cookie'), SESSION_COOKIE_NAME);
    const token = bearerToken || cookieToken;
    const claims = token ? await verifyJwt(token, getJwtSecret(c.env)) : null;
    if (!claims || claims.typ === 'public_api') {
      throw new HttpError(401, '未登录或会话已过期', 'UNAUTHORIZED');
    }
    // CSRF guard when authenticating via Cookie on mutating requests
    const method = (c.req.method || 'GET').toUpperCase();
    if (!bearerToken && cookieToken && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const origin = c.req.header('origin');
      const fetchSite = (c.req.header('sec-fetch-site') || '').toLowerCase();
      if (fetchSite === 'cross-site') {
        throw new HttpError(403, '跨站请求被拒绝（CSRF 校验失败）', 'CSRF_FORBIDDEN');
      }
      if (origin) {
        const parsedReqUrl = new URL(c.req.url);
        const expectedOrigin =
          parsedReqUrl.protocol === 'http:' && isHttpsRequest(c.req.url, c.req.raw.headers)
            ? `https://${parsedReqUrl.host}`
            : parsedReqUrl.origin;
        if (origin !== expectedOrigin) {
          throw new HttpError(403, '跨站请求被拒绝（CSRF 校验失败）', 'CSRF_FORBIDDEN');
        }
      } else if (fetchSite !== 'same-origin') {
        throw new HttpError(403, '跨站请求被拒绝（CSRF 校验失败）', 'CSRF_FORBIDDEN');
      }
    }
    const user = await verifySessionUser(c.env.DB, claims.sub, claims.tv);
    if (adminOnly && user.role !== 'admin') {
      throw new HttpError(403, '需要管理员权限', 'FORBIDDEN');
    }
    c.set('user', user);
    await next();
  };
