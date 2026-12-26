import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env.ts';
import { getJwtSecret } from '../env.ts';
import { verifyJwt } from './crypto.ts';
import type { RealtimePushEvent } from './realtime.ts';

export class RelayRealtimeHub extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/broadcast' && request.method === 'POST') {
      const data = (await request.json()) as {
        userId: number;
        broadcastAdmins?: boolean;
        event: RealtimePushEvent;
      };
      const socketSet = new Set<WebSocket>(this.ctx.getWebSockets(`user:${data.userId}`));
      if (data.broadcastAdmins) {
        for (const adminSocket of this.ctx.getWebSockets('role:admin')) {
          socketSet.add(adminSocket);
        }
      }
      const serialized = JSON.stringify(data.event);
      for (const socket of socketSet) {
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
      return Response.json({ delivered: socketSet.size });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const token = url.searchParams.get('token') || '';
      const claims = await verifyJwt(token, getJwtSecret(this.env));
      if (!claims) {
        return new Response('Unauthorized', { status: 401 });
      }
      const userRow = await this.env.DB.prepare('SELECT status, token_version, role FROM users WHERE id = ?')
        .bind(claims.sub)
        .first<{ status: string; token_version: number; role: string }>();
      if (!userRow || userRow.status !== 'active' || Number(userRow.token_version) !== claims.tv) {
        return new Response('Unauthorized', { status: 401 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      const tags = [`user:${claims.sub}`];
      if (userRow.role === 'admin') {
        tags.push('role:admin');
      }
      this.ctx.acceptWebSocket(server, tags);
      server.send(JSON.stringify({ type: 'connected', payload: { userId: claims.sub } }));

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
