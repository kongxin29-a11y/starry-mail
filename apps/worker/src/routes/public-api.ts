import { Hono } from 'hono';
import { z } from '@starry-mail/shared';
import { ensureSeeded } from '../db/seed.ts';
import { recordAuditLog } from '../services/extras.ts';
import { HttpError, getJwtSecret } from '../env.ts';
import { verifyAttachmentProxyParams, verifyImageProxyParams, verifyJwt } from '../lib/crypto.ts';
import { getEmailAttachmentBinary } from '../services/attachments.ts';
import { isBlockedSsrfHost } from '../lib/net.ts';
import {
  createPublicUser,
  generatePublicApiToken,
  queryPublicEmailDetail,
  queryPublicEmailList,
  queryPublicLatestOtp
} from '../services/public-api.ts';
import { enforceRateLimit, enforceTurnstilePolicy, extractClientIp } from '../services/turnstile.ts';
import { processBrevoWebhook, processResendWebhook } from '../services/webhook.ts';
import { extractBearerToken, parseJson, readCappedBodyText, readCookie, SESSION_COOKIE_NAME, type AppEnv } from './shared.ts';

export function createPublicApiRoutes() {
  const app = new Hono<AppEnv>();

  app.post('/api/public/genToken', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`public_token:${ip}`, 20, 60_000, c.env.RATE_LIMIT_AUTH);
    const body = await parseJson(
      c.req.raw,
      z.object({ email: z.string().email().max(254), password: z.string().min(4).max(128), turnstileToken: z.string().optional() })
    );
    await enforceRateLimit(`public_token_email:${body.email.trim().toLowerCase()}`, 10, 60_000, c.env.RATE_LIMIT_AUTH);
    await enforceTurnstilePolicy(c.env, 'login', body.turnstileToken, ip);
    const data = await generatePublicApiToken(c.env, body);
    await recordAuditLog(c.env.DB, { id: 0, email: body.email }, 'public.token', '生成开放 API Token', ip);
    return c.json({ ok: true, ...data });
  });

  const extractPublicToken = (authHeader: string | undefined, bodyToken: string | undefined): string => {
    const headerToken = extractBearerToken(authHeader);
    const token = headerToken || (bodyToken?.trim() || '');
    if (token.length < 10) {
      throw new HttpError(401, '缺少开放 API Token（请通过 Authorization: Bearer 或请求体 token 传入）', 'MISSING_PUBLIC_TOKEN');
    }
    return token;
  };

  app.post('/api/public/emailList', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`public_list:${ip}`, 120, 60_000, c.env.RATE_LIMIT_API);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().optional(),
        toAddress: z.string().max(254).optional(),
        fromAddress: z.string().max(254).optional(),
        subject: z.string().max(500).optional(),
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
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`public_detail:${ip}`, 120, 60_000, c.env.RATE_LIMIT_API);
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
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`public_otp:${ip}`, 120, 60_000, c.env.RATE_LIMIT_API);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().optional(),
        toAddress: z.string().max(254).optional(),
        fromAddress: z.string().max(254).optional()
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
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`public_add_user:${ip}`, 30, 60_000, c.env.RATE_LIMIT_API);
    const body = await parseJson(
      c.req.raw,
      z.object({
        token: z.string().optional(),
        localPart: z.string().min(1).max(64),
        domain: z.string().min(1).max(128),
        password: z.string().min(6).max(128),
        name: z.string().max(64).optional()
      })
    );
    const token = extractPublicToken(c.req.header('authorization'), body.token);
    const user = await createPublicUser(c.env, { ...body, token });
    return c.json({ ok: true, user }, 201);
  });

  app.get('/api/proxy/image', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`proxy_img:${ip}`, 240, 60_000, c.env.RATE_LIMIT_INGRESS);

    const rawTargetUrl = c.req.query('url') || '';
    const expParam = c.req.query('exp') || '';
    const sigParam = c.req.query('sig') || '';
    const secret = getJwtSecret(c.env);

    const isKnownAvatarHost =
      rawTargetUrl.startsWith('https://icons.duckduckgo.com/') ||
      rawTargetUrl.startsWith('https://q1.qlogo.cn/') ||
      rawTargetUrl.startsWith('https://www.gravatar.com/');

    // Allow either a valid URL-bound HMAC signature (for sandboxed iframe images)
    // OR an active user session strictly for known avatar hosts.
    const hasValidSig =
      Boolean(expParam && sigParam && rawTargetUrl) &&
      (await verifyImageProxyParams(rawTargetUrl, expParam, sigParam, secret));

    if (!hasValidSig) {
      const bearerToken = extractBearerToken(c.req.header('authorization'));
      const cookieToken = readCookie(c.req.header('cookie'), SESSION_COOKIE_NAME);
      const sessionToken = bearerToken || cookieToken;
      const claims = sessionToken ? await verifyJwt(sessionToken, secret) : null;
      if (!claims || claims.typ === 'public_api') {
        return c.text('Unauthorized', 401);
      }
      const userRow = await c.env.DB.prepare('SELECT status, token_version FROM users WHERE id = ?')
        .bind(claims.sub)
        .first<{ status: string; token_version: number }>();
      if (!userRow || userRow.status !== 'active' || Number(userRow.token_version) !== claims.tv) {
        return c.text('Unauthorized', 401);
      }
      if (!isKnownAvatarHost) {
        return c.text('Forbidden', 403);
      }
    }

    let currentUrl = rawTargetUrl;
    let upstream: Response | null = null;
    for (let hop = 0; hop < 5; hop += 1) {
      let parsed: URL;
      try {
        parsed = new URL(currentUrl);
      } catch {
        return c.text('Invalid URL', 400);
      }
      if (parsed.protocol !== 'https:') {
        return c.text('Only HTTPS is supported', 400);
      }
      if (parsed.username || parsed.password) {
        return c.text('Invalid URL', 400);
      }
      if (parsed.port && parsed.port !== '443') {
        return c.text('Blocked port', 403);
      }
      if (isBlockedSsrfHost(parsed.hostname)) {
        return c.text('Blocked host', 403);
      }
      let res: Response;
      try {
        res = await fetch(parsed.toString(), {
          headers: { 'user-agent': 'StarryMail-Image-Proxy' },
          redirect: 'manual',
          signal: AbortSignal.timeout(8000)
        });
      } catch {
        return c.text('Upstream fetch failed', 502);
      }
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        await res.body?.cancel().catch(() => {});
        if (!loc) return c.text('Invalid redirect', 502);
        try {
          currentUrl = new URL(loc, parsed).toString();
        } catch {
          return c.text('Invalid redirect', 502);
        }
        continue;
      }
      upstream = res;
      break;
    }
    if (!upstream) return c.text('Too many redirects', 502);
    if (!upstream.ok) {
      await upstream.body?.cancel().catch(() => {});
      const isNotFound = upstream.status === 404;
      return new Response('Upstream not found', {
        status: isNotFound ? 404 : 502,
        headers: { 'cache-control': isNotFound ? 'private, max-age=300' : 'no-store' }
      });
    }
    const contentLen = Number(upstream.headers.get('content-length') || 0);
    if (contentLen > 5 * 1024 * 1024) {
      await upstream.body?.cancel().catch(() => {});
      return c.text('Image too large', 413);
    }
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
      'image/vnd.microsoft.icon',
      'image/svg+xml'
    ]);
    if (!allowedRaster.has(ct)) {
      await upstream.body?.cancel().catch(() => {});
      return c.text('Unsupported image type', 400);
    }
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
        'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        'x-content-type-options': 'nosniff',
        'cache-control': isKnownAvatarHost ? 'private, max-age=86400' : 'private, max-age=3600'
      }
    });
  });

  app.get('/api/proxy/attachment', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`proxy_att:${ip}`, 240, 60_000, c.env.RATE_LIMIT_INGRESS);

    const emailIdParam = c.req.query('emailId') || '';
    const attId = c.req.query('attId') || '';
    const expParam = c.req.query('exp') || '';
    const sigParam = c.req.query('sig') || '';
    const secret = getJwtSecret(c.env);

    const ok = await verifyAttachmentProxyParams(emailIdParam, attId, expParam, sigParam, secret);
    if (!ok) return c.text('Unauthorized', 401);

    const emailId = Number.parseInt(emailIdParam, 10);
    const att = await getEmailAttachmentBinary(c.env, emailId, attId, 0, 'admin');
    const ct = (att.mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const allowedInlineImages = new Set([
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/gif',
      'image/webp',
      'image/avif',
      'image/bmp',
      'image/x-icon',
      'image/vnd.microsoft.icon',
      'image/svg+xml'
    ]);
    if (!allowedInlineImages.has(ct)) {
      return c.text('Unsupported image type', 400);
    }
    return new Response(att.body, {
      status: 200,
      headers: {
        'content-type': ct,
        'content-disposition': 'attachment',
        'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, max-age=3600'
      }
    });
  });

  const MAX_WEBHOOK_BYTES = 512 * 1024;

  app.post('/api/webhooks/brevo', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`webhook_brevo:${ip}`, 180, 60_000, c.env.RATE_LIMIT_INGRESS);
    const rawBody = await readCappedBodyText(c.req.raw, MAX_WEBHOOK_BYTES);
    let payload: unknown = null;
    try {
      payload = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      payload = null;
    }
    const secret =
      c.req.header('x-starrymail-webhook-secret') ||
      c.req.header('x-relay-webhook-secret') ||
      c.req.header('x-brevo-secret');
    const result = await processBrevoWebhook(c.env, payload, secret);
    return c.json({ ok: true, ...result });
  });

  app.post('/api/webhooks/resend', async (c) => {
    await ensureSeeded(c.env);
    const ip = extractClientIp(c.req.raw.headers);
    await enforceRateLimit(`webhook_resend:${ip}`, 180, 60_000, c.env.RATE_LIMIT_INGRESS);
    const rawBody = await readCappedBodyText(c.req.raw, MAX_WEBHOOK_BYTES);
    const result = await processResendWebhook(c.env, rawBody, c.req.raw.headers);
    return c.json({ ok: true, ...result });
  });

  return app;
}
