import type { Env } from '../env.ts';

export interface RealtimePushEvent {
  type: 'email:new' | 'email:status' | 'alias:updated';
  payload: Record<string, unknown>;
}

export async function pushRealtimeEvent(
  env: Env,
  userId: number,
  event: RealtimePushEvent,
  options?: { broadcastAdmins?: boolean }
): Promise<void> {
  if (!env.REALTIME_HUB) return;
  try {
    const id = env.REALTIME_HUB.idFromName('global-hub');
    const stub = env.REALTIME_HUB.get(id);
    await stub.fetch('https://hub.internal/broadcast', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId, broadcastAdmins: Boolean(options?.broadcastAdmins), event })
    });
  } catch {
    // Non-fatal in environments without Durable Objects active
  }
}
