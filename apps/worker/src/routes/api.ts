import { Hono } from 'hono';
import { HttpError, getJwtSecret } from '../env.ts';
import { ensureSeeded } from '../db/seed.ts';
import { verifyJwt } from '../lib/crypto.ts';
import { verifySessionUser } from '../services/auth.ts';
import { createAdminRoutes } from './admin.ts';
import { createAliasRoutes } from './aliases.ts';
import { createAuthRoutes } from './auth.ts';
import { createEmailRoutes } from './emails.ts';
import { createHealthRoutes } from './health.ts';
import { createMeRoutes } from './me.ts';
import { createPublicApiRoutes } from './public-api.ts';
import { consumeWsTicket, issueWsTicket, requireAuth, type AppDeps, type AppEnv } from './shared.ts';

export function createApp(deps?: AppDeps) {
  const app = new Hono<AppEnv>();

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json({ ok: false, code: error.code, message: error.message }, error.status as any);
    }
    console.error(
      'Unhandled worker error:',
      error instanceof Error ? `${error.name}: ${error.message}\n${error.stack || ''}` : String(error)
    );
    return c.json({ ok: false, code: 'INTERNAL_ERROR', message: '服务器内部错误' }, 500);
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

  // One-time WebSocket ticket exchange (avoids putting full JWT in query string)
  app.post('/api/me/ws-ticket', async (c) => {
    const user = c.get('user');
    const ticket = issueWsTicket(user.id, 30_000);
    return c.json({ ok: true, ticket, expiresInSeconds: 30 });
  });

  // WebSocket upgrade for live arrival push
  app.get('/ws', async (c) => {
    await ensureSeeded(c.env);
    const ticket = c.req.query('ticket') || '';
    let userId: number | null = ticket ? consumeWsTicket(ticket) : null;
    if (!userId) {
      const token = c.req.query('token') || '';
      const claims = token ? await verifyJwt(token, getJwtSecret(c.env)) : null;
      if (!claims) return c.text('Unauthorized', 401);
      await verifySessionUser(c.env.DB, claims.sub, claims.tv);
      userId = claims.sub;
    }
    if (!c.env.REALTIME_HUB) return c.text('Realtime hub unavailable', 503);
    const stub = c.env.REALTIME_HUB.get(c.env.REALTIME_HUB.idFromName(`user:${userId}`));
    return stub.fetch(c.req.raw);
  });

  app.route('/api/health', createHealthRoutes());

  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.text('Not Found', 404);
  });

  return app;
}
