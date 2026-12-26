import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
import { ensureSeeded } from '../db/seed.ts';
import { recordAuditLog } from '../services/extras.ts';
import { HttpError } from '../env.ts';
import {
  createPublicUser,
  generatePublicApiToken,
  queryPublicEmailDetail,
  queryPublicEmailList,
  queryPublicLatestOtp
} from '../services/public-api.ts';
import { enforceRateLimit, enforceTurnstilePolicy } from '../services/turnstile.ts';
import { processBrevoWebhook } from '../services/webhook.ts';
import { parseJson, type AppEnv } from './shared.ts';

export function createPublicApiRoutes() {
  const app = new Hono<AppEnv>();

  app.post('/api/public/genToken', async (c) => {
    await ensureSeeded(c.env);
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || '127.0.0.1';
    enforceRateLimit(`public_token:${ip}`, 20, 60_000);
    const body = await parseJson(
      c.req.raw,
      z.object({ email: z.string().email(), password: z.string().min(4), turnstileToken: z.string().optional() })
    );
    await enforceTurnstilePolicy(c.env.DB, 'login', body.turnstileToken, ip);
    const data = await generatePublicApiToken(c.env, body);
    await recordAuditLog(c.env.DB, { id: 0, email: body.email }, 'public.token', '生成开放 API Token', ip);
    return c.json({ ok: true, ...data });
  });

  const extractPublicToken = (authHeader: string | undefined, bodyToken: string | undefined): string => {
    const headerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const token = headerToken || (bodyToken?.trim() || '');
    if (token.length < 10) {
      throw new HttpError(401, '缺少开放 API Token（请通过 Authorization: Bearer 或请求体 token 传入）', 'MISSING_PUBLIC_TOKEN');
    }
    return token;
  };

  app.post('/api/public/emailList', async (c) => {
    await ensureSeeded(c.env);
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || '127.0.0.1';
    enforceRateLimit(`public_list:${ip}`, 120, 60_000);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().optional(),
        toAddress: z.string().optional(),
        fromAddress: z.string().optional(),
        subject: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional(),
        includeBody: z.boolean().optional()
      })
    );
    const token = extractPublicToken(c.req.header('authorization'), body.token);
    const items = await queryPublicEmailList(c.env, { ...body, token });
    return c.json({ ok: true, items });
  });

  app.post('/api/public/emailDetail', async (c) => {
    await ensureSeeded(c.env);
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || '127.0.0.1';
    enforceRateLimit(`public_detail:${ip}`, 120, 60_000);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().optional(),
        id: z.number().int().positive()
      })
    );
    const token = extractPublicToken(c.req.header('authorization'), body.token);
    const email = await queryPublicEmailDetail(c.env, { token, id: body.id });
    return c.json({ ok: true, email });
  });

  app.post('/api/public/otp', async (c) => {
    await ensureSeeded(c.env);
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || '127.0.0.1';
    enforceRateLimit(`public_otp:${ip}`, 120, 60_000);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().optional(),
        toAddress: z.string().optional(),
        fromAddress: z.string().optional()
      })
    );
    const token = extractPublicToken(c.req.header('authorization'), body.token);
    const otp = await queryPublicLatestOtp(c.env, {
      token,
      toAddress: body.toAddress,
      fromAddress: body.fromAddress
    });
    return c.json({ ok: true, ...otp });
  });

  app.post('/api/public/addUser', async (c) => {
    await ensureSeeded(c.env);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().optional(),
        localPart: z.string().min(1),
        domain: z.string().min(1),
        password: z.string().min(6),
        name: z.string().optional()
      })
    );
    const token = extractPublicToken(c.req.header('authorization'), body.token);
    const user = await createPublicUser(c.env, { ...body, token });
    return c.json({ ok: true, user }, 201);
  });

  app.get('/api/proxy/image', async (c) => {
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || '127.0.0.1';
    enforceRateLimit(`proxy_img:${ip}`, 240, 60_000);
    const isBlockedHost = (hostname: string): boolean => {
      const h = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
      if (
        !h ||
        h === 'localhost' ||
        h === '::1' ||
        h === '::' ||
        h === '0:0:0:0:0:0:0:1' ||
        h.endsWith('.local') ||
        h.endsWith('.internal')
      ) {
        return true;
      }
      if (
        h === '0.0.0.0' ||
        h === '127.0.0.1' ||
        h.startsWith('127.') ||
        h.startsWith('10.') ||
        h.startsWith('192.168.') ||
        h.startsWith('169.254.') ||
        h.startsWith('100.64.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
        /^0x/i.test(h) ||
        /^\d+$/.test(h) ||
        h.includes('::ffff:') ||
        h.startsWith('fc') ||
        h.startsWith('fd') ||
        h.startsWith('fe80:')
      ) {
        return true;
      }
      return false;
    };

    let currentUrl = c.req.query('url') || '';
    let upstream: Response | null = null;
    for (let hop = 0; hop < 3; hop += 1) {
      let parsed: URL;
      try {
        parsed = new URL(currentUrl);
      } catch {
        return c.text('Invalid URL', 400);
      }
      if (parsed.protocol !== 'https:') {
        return c.text('Only HTTPS is supported', 400);
      }
      if (isBlockedHost(parsed.hostname)) {
        return c.text('Blocked host', 403);
      }
      const res = await fetch(parsed.toString(), {
        headers: { 'user-agent': 'StarryMail-Image-Proxy' },
        redirect: 'manual',
        signal: AbortSignal.timeout(4000)
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) return c.text('Invalid redirect', 502);
        currentUrl = new URL(loc, parsed).toString();
        continue;
      }
      upstream = res;
      break;
    }
    if (!upstream) return c.text('Too many redirects', 502);
    if (!upstream.ok) return c.text('Upstream error', 502);
    const contentLen = Number(upstream.headers.get('content-length') || 0);
    if (contentLen > 5 * 1024 * 1024) return c.text('Image too large', 413);
    const ct = (upstream.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const allowedRaster = new Set([
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/gif',
      'image/webp',
      'image/avif',
      'image/bmp',
      'image/x-icon',
      'image/vnd.microsoft.icon'
    ]);
    if (!allowedRaster.has(ct)) return c.text('Unsupported image type', 400);
    const maxBytes = 5 * 1024 * 1024;
    let totalRead = 0;
    const reader = upstream.body?.getReader();
    const limitedStream = reader
      ? new ReadableStream<Uint8Array>({
          async pull(controller) {
            const { done, value } = await reader.read();
            if (done) {
              controller.close();
              return;
            }
            totalRead += value.byteLength;
            if (totalRead > maxBytes) {
              await reader.cancel();
              controller.error(new Error('Image too large'));
              return;
            }
            controller.enqueue(value);
          },
          cancel() {
            void reader.cancel();
          }
        })
      : null;
    return new Response(limitedStream, {
      status: 200,
      headers: {
        'content-type': ct,
        'content-disposition': 'attachment',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
        'x-content-type-options': 'nosniff',
        'cache-control': 'public, max-age=3600'
      }
    });
  });

  app.post('/api/webhooks/brevo', async (c) => {
    await ensureSeeded(c.env);
    const payload = await c.req.json().catch(() => null);
    const secret =
      c.req.header('x-starrymail-webhook-secret') ||
      c.req.header('x-relay-webhook-secret') ||
      c.req.header('x-brevo-secret');
    const result = await processBrevoWebhook(c.env, payload, secret);
    return c.json({ ok: true, ...result });
  });

  return app;
}
