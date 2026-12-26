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

export async function parseJson<S extends z.ZodTypeAny>(request: Request, schema: S): Promise<z.output<S>> {
  const raw = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message || '请求参数格式有误', 'VALIDATION_ERROR');
  }
  return parsed.data;
}

export async function logAudit(
  c: any,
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
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
}

export function buildSessionCookie(requestUrl: string, token: string, maxAgeSeconds = 7 * 86400): string {
  const isHttps = requestUrl.startsWith('https://');
  const attrs = [`${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export const requireAuth =
  (adminOnly = false) =>
  async (c: any, next: () => Promise<void>) => {
    await ensureSeeded(c.env);
    const authHeader = c.req.header('authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = readCookie(c.req.header('cookie'), SESSION_COOKIE_NAME);
    const token = bearerToken || cookieToken;
    const claims = token ? await verifyJwt(token, getJwtSecret(c.env)) : null;
    if (!claims) {
      throw new HttpError(401, '未登录或会话已过期', 'UNAUTHORIZED');
    }
    // Lightweight CSRF guard when authenticating via Cookie on mutating requests
    const method = (c.req.method || 'GET').toUpperCase();
    if (!bearerToken && cookieToken && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const origin = c.req.header('origin');
      if (origin) {
        const reqOrigin = new URL(c.req.url).origin;
        if (origin !== reqOrigin) {
          throw new HttpError(403, '跨站请求被拒绝（CSRF 校验失败）', 'CSRF_FORBIDDEN');
        }
      }
    }
    const user = await verifySessionUser(c.env.DB, claims.sub, claims.tv);
    if (adminOnly && user.role !== 'admin') {
      throw new HttpError(403, '需要管理员权限', 'FORBIDDEN');
    }
    c.set('user', user);
    await next();
  };

const wsTickets = new Map<string, { userId: number; expiresAt: number }>();

export function issueWsTicket(userId: number, ttlMs = 30_000): string {
  const now = Date.now();
  if (wsTickets.size > 500) {
    for (const [k, v] of wsTickets.entries()) {
      if (v.expiresAt <= now) wsTickets.delete(k);
    }
  }
  const ticket = crypto.randomUUID().replace(/-/g, '');
  wsTickets.set(ticket, { userId, expiresAt: now + ttlMs });
  return ticket;
}

export function consumeWsTicket(ticket: string): number | null {
  const entry = wsTickets.get(ticket);
  if (!entry) return null;
  wsTickets.delete(ticket);
  if (entry.expiresAt <= Date.now()) return null;
  return entry.userId;
}
