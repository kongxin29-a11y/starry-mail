import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { HttpError, getJwtSecret } from '../env.ts';
import { ensureSeeded } from '../db/seed.ts';
import { signWsTicket, verifyWsTicket } from '../lib/crypto.ts';
import { createAdminRoutes } from './admin.ts';
import { createAliasRoutes } from './aliases.ts';
import { createAuthRoutes } from './auth.ts';
import { createEmailRoutes } from './emails.ts';
import { createHealthRoutes } from './health.ts';
import { createMeRoutes } from './me.ts';
import { createPublicApiRoutes } from './public-api.ts';
import { enforceRateLimit } from '../services/turnstile.ts';
import { isHttpsRequest, requireAuth, type AppDeps, type AppEnv } from './shared.ts';

export function createApp(deps?: AppDeps) {
  const app = new Hono<AppEnv>();

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json({ ok: false, code: error.code, message: error.message }, error.status as ContentfulStatusCode);
    }
    console.error(
      'Unhandled worker error:',
      error instanceof Error ? `${error.name}: ${error.message}\n${error.stack || ''}` : String(error)
    );
    return c.json({ ok: false, code: 'INTERNAL_ERROR', message: '服务器内部错误' }, 500);
  });

  // Baseline security headers on API responses (safely skip WebSocket 101 upgrades)
  app.use('*', async (c, next) => {
    await next();
    if (c.res.status === 101 || (c.res as { webSocket?: unknown }).webSocket) {
      return;
    }
    const isHttps = isHttpsRequest(c.req.url, c.req.raw.headers);
    const setHeaderSafe = (name: string, value: string) => {
      try {
        if (!c.res.headers.has(name)) {
          c.res.headers.set(name, value);
        }
      } catch {
        const cloned = new Headers(c.res.headers);
        if (!cloned.has(name)) {
          cloned.set(name, value);
          c.res = new Response(c.res.body, {
            status: c.res.status,
            statusText: c.res.statusText,
            headers: cloned
          });
        }
      }
    };
    setHeaderSafe('x-content-type-options', 'nosniff');
    setHeaderSafe('x-frame-options', 'DENY');
    setHeaderSafe('referrer-policy', 'strict-origin-when-cross-origin');
    if (c.req.path.startsWith('/api/')) {
      setHeaderSafe('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
      setHeaderSafe('cache-control', 'no-store');
    }
    if (isHttps) {
      setHeaderSafe('strict-transport-security', 'max-age=31536000; includeSubDomains');
    }
  });

  // Public routes
  app.route('/', createAuthRoutes(deps));
  app.route('/', createPublicApiRoutes());

  // Protected route middleware
  app.use('/api/me/*', requireAuth());
  app.use('/api/aliases*', requireAuth());
  app.use('/api/emails*', requireAuth());
  app.use('/api/admin/*', requireAuth(true));

  // Protected domain routes
  app.route('/', createMeRoutes());
  app.route('/', createAliasRoutes(deps));
  app.route('/', createEmailRoutes(deps));
  app.route('/', createAdminRoutes(deps));

  // One-time stateless HMAC WebSocket ticket exchange (works across all isolates)
  app.post('/api/me/ws-ticket', async (c) => {
    const user = c.get('user');
    await enforceRateLimit(`ws_ticket:${user.id}`, 60, 60_000, c.env.RATE_LIMIT_API);
    const row = await c.env.DB.prepare('SELECT token_version FROM users WHERE id = ?')
      .bind(user.id)
      .first<{ token_version: number }>();
    const ticket = await signWsTicket(user.id, Number(row?.token_version || 0), getJwtSecret(c.env), 30);
    return c.json({ ok: true, ticket, expiresInSeconds: 30 });
  });

  // WebSocket upgrade for live arrival push (ticket-only, no JWT in URL)
  app.get('/ws', async (c) => {
    await ensureSeeded(c.env);
    const ticket = c.req.query('ticket') || '';
    const claims = ticket ? await verifyWsTicket(ticket, getJwtSecret(c.env)) : null;
    if (!claims) return c.text('Unauthorized', 401);
    if (!c.env.REALTIME_HUB) return c.text('Realtime hub unavailable', 503);
    const stub = c.env.REALTIME_HUB.get(c.env.REALTIME_HUB.idFromName(`user:${claims.uid}`));
    return stub.fetch(c.req.raw);
  });

  app.route('/api/health', createHealthRoutes());

  app.all('/api/*', (c) => c.json({ ok: false, code: 'NOT_FOUND', message: 'API endpoint not found' }, 404));

  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.text('Not Found', 404);
  });

  return app;
}
