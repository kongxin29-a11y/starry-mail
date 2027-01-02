import type { Env } from '../env.ts';

export interface RealtimePushEvent {
  type: 'email:new' | 'email:status' | 'alias:updated';
  payload: Record<string, unknown>;
}

async function sendToUserShard(env: Env, userId: number, event: RealtimePushEvent): Promise<void> {
  if (!env.REALTIME_HUB) return;
  const stub = env.REALTIME_HUB.get(env.REALTIME_HUB.idFromName(`user:${userId}`));
  await stub.fetch('https://hub.internal/broadcast', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ userId, event })
  });
}

export async function pushRealtimeEvent(
  env: Env,
  userId: number,
  event: RealtimePushEvent,
  options?: { broadcastAdmins?: boolean }
): Promise<void> {
  if (!env.REALTIME_HUB) return;
  try {
    const targets = new Set<number>();
    if (userId > 0) {
      targets.add(userId);
    }
    if (options?.broadcastAdmins) {
      const { results } = await env.DB.prepare("SELECT id FROM users WHERE role = 'admin' AND status = 'active'").all<{
        id: number;
      }>();
      for (const row of results) {
        if (row.id > 0) targets.add(row.id);
      }
    }
    if (targets.size === 0) return;
    await Promise.allSettled(Array.from(targets).map((uid) => sendToUserShard(env, uid, event)));
  } catch {
    // Non-fatal in environments without Durable Objects active
  }
}

export async function disconnectRealtimeUser(env: Env, userId: number): Promise<void> {
  if (!env.REALTIME_HUB) return;
  try {
    const stub = env.REALTIME_HUB.get(env.REALTIME_HUB.idFromName(`user:${userId}`));
    await stub.fetch('https://hub.internal/disconnect', { method: 'POST' });
  } catch {
    // Non-fatal
  }
}
