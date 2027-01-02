import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ensureSeeded } from '../apps/worker/src/db/seed.ts';
import type { Env } from '../apps/worker/src/env.ts';
import { verifyWsTicket } from '../apps/worker/src/lib/crypto.ts';
import { createApp } from '../apps/worker/src/routes/api.ts';
import { ingestInboundEmail } from '../apps/worker/src/services/message.ts';
import { createSqliteD1 } from '../apps/worker/test/sqlite-d1.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'apps/worker/dist');
const PORT = Number(process.env.E2E_PORT || 4178);

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8'
};

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }
  const header = Buffer.alloc(4);
  header[0] = 0x81;
  header[1] = 126;
  header.writeUInt16BE(payload.length, 2);
  return Buffer.concat([header, payload]);
}

async function getNewestMtimeMs(target: string): Promise<number> {
  const stat = await fs.stat(target);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = stat.mtimeMs;
  const entries = await fs.readdir(target, { withFileTypes: true });
  for (const entry of entries) {
    const childMtime = await getNewestMtimeMs(path.join(target, entry.name));
    if (childMtime > newest) newest = childMtime;
  }
  return newest;
}

async function ensureWebBuilt(): Promise<void> {
  const webDir = path.join(ROOT_DIR, 'apps/web');
  const distIndex = path.join(DIST_DIR, 'index.html');
  let needsBuild = false;
  try {
    const distStat = await fs.stat(distIndex);
    const inputs = [
      path.join(webDir, 'package.json'),
      path.join(webDir, 'index.html'),
      path.join(webDir, 'src')
    ];
    for (const input of inputs) {
      if ((await getNewestMtimeMs(input)) > distStat.mtimeMs) {
        needsBuild = true;
        break;
      }
    }
  } catch {
    needsBuild = true;
  }

  if (needsBuild) {
    const viteBin = path.join(webDir, 'node_modules/vite/bin/vite.js');
    execFileSync(process.execPath, [viteBin, 'build'], {
      cwd: webDir,
      stdio: 'inherit'
    });
  }
}

const assetsFetcher: Fetcher = {
  async fetch(input: RequestInfo | URL): Promise<Response> {
    const reqUrl = typeof input === 'string' ? new URL(input) : input instanceof URL ? input : new URL(input.url);
    const relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    const candidate = path.resolve(DIST_DIR, relPath || 'index.html');
    const isInsideDist = candidate === DIST_DIR || candidate.startsWith(`${DIST_DIR}${path.sep}`);
    const targetPath = isInsideDist ? candidate : path.join(DIST_DIR, 'index.html');

    let filePath = targetPath;
    try {
      const stat = await fs.stat(filePath);
      if (stat.isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
    } catch {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    try {
      const data = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      return new Response(data, {
        status: 200,
        headers: { 'content-type': MIME_MAP[ext] || 'application/octet-stream' }
      });
    } catch {
      return new Response('Dist assets not built. Run pnpm build first.', { status: 404 });
    }
  }
} as Fetcher;

async function main() {
  await ensureWebBuilt();

  const env: Env = {
    DB: createSqliteD1(),
    ASSETS: assetsFetcher,
    SITE_NAME: 'StarryMail',
    DOMAINS: 'example.com,relay.dev',
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD: 'admin123456',
    JWT_SECRET: 'e2e-test-jwt-secret-key',
    SETTINGS_KEK: 'e2e-test-static-kek-secret-32bytes!',
    BREVO_WEBHOOK_SECRET: 'e2e-webhook-secret'
  };

  await ensureSeeded(env);
  await ingestInboundEmail(env, {
    toAddress: 'admin@example.com',
    fromName: 'GitHub Security',
    fromAddress: 'noreply@github.com',
    subject: 'Your E2E login verification code is 918273',
    textBody: 'Hi admin,\n\nUse verification code 918273 to verify your StarryMail E2E session.'
  });

  const app = createApp();

  const server = http.createServer(async (req, res) => {
    try {
      const url = `http://${req.headers.host || `127.0.0.1:${PORT}`}${req.url || '/'}`;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue;
        if (Array.isArray(v)) {
          for (const item of v) headers.append(k, item);
        } else {
          headers.set(k, v);
        }
      }

      const method = (req.method || 'GET').toUpperCase();
      const bodyChunks: Buffer[] = [];
      if (method !== 'GET' && method !== 'HEAD') {
        for await (const chunk of req) {
          bodyChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
      }
      const webReq = new Request(url, {
        method,
        headers,
        body: bodyChunks.length > 0 ? Buffer.concat(bodyChunks) : undefined
      });

      const webRes = await app.fetch(webReq, env);
      res.statusCode = webRes.status;

      const setCookies = typeof webRes.headers.getSetCookie === 'function' ? webRes.headers.getSetCookie() : [];
      webRes.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') return;
        res.setHeader(key, value);
      });
      if (setCookies.length > 0) {
        res.setHeader('set-cookie', setCookies);
      }

      const buf = Buffer.from(await webRes.arrayBuffer());
      res.end(buf);
    } catch (err) {
      res.statusCode = 500;
      res.end(err instanceof Error ? err.message : 'E2E server error');
    }
  });

  // Minimal RFC 6455 WebSocket handler so browser realtime connections handshake cleanly in E2E
  server.on('upgrade', async (req, socket) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
      const ticket = reqUrl.searchParams.get('ticket') || '';
      const claims = ticket ? await verifyWsTicket(ticket, env.JWT_SECRET!) : null;
      const wsKey = req.headers['sec-websocket-key'];
      if (reqUrl.pathname !== '/ws' || !claims || typeof wsKey !== 'string') {
        socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      const accept = createHash('sha1')
        .update(`${wsKey}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
        .digest('base64');
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
          'Upgrade: websocket\r\n' +
          'Connection: Upgrade\r\n' +
          `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
      );
      socket.write(encodeWsTextFrame(JSON.stringify({ type: 'connected', payload: { userId: claims.uid } })));
      socket.on('error', () => {});
    } catch {
      socket.destroy();
    }
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`[e2e] StarryMail server listening on http://127.0.0.1:${PORT}`);
  });
}

void main();
