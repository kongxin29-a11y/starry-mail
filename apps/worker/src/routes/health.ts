import { Hono } from 'hono';
import type { Env } from '../env.ts';

export function createHealthRoutes(): Hono<{ Bindings: Env }> {
  const health = new Hono<{ Bindings: Env }>();
  health.get('/', (c) => {
    return c.json({ ok: true, service: 'starry-mail', timestamp: new Date().toISOString() });
  });
  return health;
}
