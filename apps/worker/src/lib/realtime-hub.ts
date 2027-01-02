import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env.ts';
import { getJwtSecret } from '../env.ts';
import { verifyWsTicket } from './crypto.ts';
import type { RealtimePushEvent } from './realtime.ts';

const NONCE_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

export class RelayRealtimeHub extends DurableObject<Env> {
  private usedNonces = new Map<string, number>();
  private lastNonceCleanupMs = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    try {
      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    } catch {
      // ignore in older test runtimes
    }
  }

  private async cleanupExpiredNonces(nowSeconds: number): Promise<void> {
    const storage = this.ctx.storage;
    if (!storage || typeof storage.list !== 'function' || typeof storage.delete !== 'function') {
      return;
    }
    try {
      const entries = await storage.list<number>({ prefix: 'nonce:' });
      const expiredKeys: string[] = [];
      for (const [k, v] of entries.entries()) {
        if (typeof v === 'number' && v < nowSeconds) expiredKeys.push(k);
      }
      // DO storage.delete supports at most 128 keys per call
      for (let i = 0; i < expiredKeys.length; i += 100) {
        await storage.delete(expiredKeys.slice(i, i + 100));
      }
    } catch {
      // Non-fatal nonce cleanup failure
    }
  }

  private async scheduleNonceCleanup(nowMs: number, nowSeconds: number): Promise<void> {
    const storage = this.ctx.storage;
    if (storage && typeof storage.setAlarm === 'function' && typeof storage.getAlarm === 'function') {
      try {
        const existingAlarm = await storage.getAlarm();
        if (existingAlarm === null) {
          await storage.setAlarm(nowMs + NONCE_CLEANUP_INTERVAL_MS);
        }
        return;
      } catch {
        // Fall through to throttled inline cleanup
      }
    }
    if (nowMs - this.lastNonceCleanupMs >= NONCE_CLEANUP_INTERVAL_MS) {
      this.lastNonceCleanupMs = nowMs;
      await this.cleanupExpiredNonces(nowSeconds);
    }
  }

  async alarm(): Promise<void> {
    await this.cleanupExpiredNonces(Math.floor(Date.now() / 1000));
  }

  private async consumeNonce(nonce: string, expSeconds: number): Promise<boolean> {
    const nowMs = Date.now();
    const now = Math.floor(nowMs / 1000);
    const storageKey = `nonce:${nonce}`;
    const storage = this.ctx.storage;
    if (storage && typeof storage.get === 'function' && typeof storage.put === 'function') {
      const existing = await storage.get<number>(storageKey);
      if (typeof existing === 'number' && existing >= now) {
        return false;
      }
      await storage.put(storageKey, expSeconds);
      await this.scheduleNonceCleanup(nowMs, now);
      return true;
    }
    if (this.usedNonces.size > 200) {
      for (const [k, v] of this.usedNonces.entries()) {
        if (v < now) this.usedNonces.delete(k);
      }
    }
    if (this.usedNonces.has(nonce)) return false;
    this.usedNonces.set(nonce, expSeconds);
    return true;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/broadcast' && request.method === 'POST') {
      const data = (await request.json()) as {
        userId: number;
        event: RealtimePushEvent;
      };
      const sockets = this.ctx.getWebSockets(`user:${data.userId}`);
      const serialized = JSON.stringify(data.event);
      for (const socket of sockets) {
        try {
          socket.send(serialized);
        } catch {
          try {
            socket.close(1011, 'Send failed');
          } catch {
            // ignore
          }
        }
      }
      return Response.json({ delivered: sockets.length });
    }

    if (url.pathname === '/disconnect' && request.method === 'POST') {
      const sockets = this.ctx.getWebSockets();
      for (const socket of sockets) {
        try {
          socket.close(4001, 'Session invalidated');
        } catch {
          // ignore
        }
      }
      return Response.json({ closed: sockets.length });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const ticket = url.searchParams.get('ticket') || '';
      const claims = ticket ? await verifyWsTicket(ticket, getJwtSecret(this.env)) : null;
      if (!claims || !(await this.consumeNonce(claims.nonce, claims.exp))) {
        return new Response('Unauthorized', { status: 401 });
      }
      const userRow = await this.env.DB.prepare('SELECT status, token_version, role FROM users WHERE id = ?')
        .bind(claims.uid)
        .first<{ status: string; token_version: number; role: string }>();
      if (!userRow || userRow.status !== 'active' || Number(userRow.token_version) !== claims.tv) {
        return new Response('Unauthorized', { status: 401 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server, [`user:${claims.uid}`]);
      server.send(JSON.stringify({ type: 'connected', payload: { userId: claims.uid } }));

      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response('Not Found', { status: 404 });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (message === 'ping') {
      ws.send('pong');
    }
  }
}
