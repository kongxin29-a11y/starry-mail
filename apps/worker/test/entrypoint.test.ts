import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/env.ts';
import { ensureSeeded } from '../src/db/seed.ts';
import { createSqliteD1 } from './sqlite-d1.ts';

// Stub cloudflare:workers DurableObject base class so index.ts can be imported directly under Node/Vitest
vi.mock('cloudflare:workers', () => ({
  DurableObject: class DurableObject {
    ctx: unknown;
    env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  }
}));

const { default: worker } = await import('../src/index.ts');

function makeEnv(overrides?: Partial<Env>): Env {
  return {
    DB: createSqliteD1(),
    DOMAINS: 'example.com,relay.dev',
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD: 'admin123456',
    JWT_SECRET: 'entrypoint-test-jwt-secret',
    BREVO_WEBHOOK_SECRET: 'hook-secret-123',
    ...overrides
  };
}

function makeRawEmailMessage(opts: {
  from: string;
  to: string;
  rawText: string;
  rawSize?: number;
  headers?: Record<string, string>;
}) {
  const bytes = new TextEncoder().encode(opts.rawText);
  let rejectedReason: string | null = null;
  const forwardedTo: string[] = [];
  const message = {
    from: opts.from,
    to: opts.to,
    raw: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      }
    }),
    rawSize: opts.rawSize ?? bytes.byteLength,
    headers: new Headers(opts.headers || {}),
    setReject(reason: string) {
      rejectedReason = reason;
    },
    async forward(rcptTo: string) {
      forwardedTo.push(rcptTo);
    },
    async reply() {}
  } as unknown as ForwardableEmailMessage;

  return {
    message,
    getRejected: () => rejectedReason,
    getForwarded: () => forwardedTo
  };
}

describe('Worker entrypoint (index.ts)', () => {
  it('ingests a valid MIME email and rejects messages exceeding 25 MB', async () => {
    const env = makeEnv();
    const rawMime = [
      'From: Sender <sender@outside.test>',
      'To: admin@example.com',
      'Subject: Entrypoint Ingest Test',
      'Message-ID: <entry-1@outside.test>',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Hello! Your verification code is 739104.'
    ].join('\r\n');

    const okMsg = makeRawEmailMessage({
      from: 'sender@outside.test',
      to: 'admin@example.com',
      rawText: rawMime
    });
    await worker.email(okMsg.message, env);
    expect(okMsg.getRejected()).toBeNull();

    const stored = await env.DB.prepare(
      "SELECT subject, otp_code, from_address FROM emails WHERE message_id = '<entry-1@outside.test>'"
    ).first<{ subject: string; otp_code: string | null; from_address: string }>();
    expect(stored).toEqual({
      subject: 'Entrypoint Ingest Test',
      otp_code: '739104',
      from_address: 'sender@outside.test'
    });

    const oversizeMsg = makeRawEmailMessage({
      from: 'big@outside.test',
      to: 'admin@example.com',
      rawText: rawMime,
      rawSize: 26 * 1024 * 1024
    });
    await worker.email(oversizeMsg.message, env);
    expect(oversizeMsg.getRejected()).toMatch(/^552 5\.3\.4/);
  });

  it('loops scheduled trash purge across multiple batches and purges old audit logs', async () => {
    const env = makeEnv();
    await ensureSeeded(env);

    const oldTrashIso = new Date(Date.now() - 45 * 86_400_000).toISOString();
    const recentTrashIso = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const oldAuditIso = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const recentAuditIso = new Date().toISOString();

    // Insert 205 expired trash emails (> 160 per-iteration batch limit) + 1 fresh trash email
    const inserts: D1PreparedStatement[] = [];
    for (let i = 0; i < 205; i += 1) {
      inserts.push(
        env.DB.prepare(
          `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_address, subject, deleted_at, created_at)
           VALUES (1, 1, 'admin@example.com', ?, 'inbound', 'old@test.dev', 'Expired', ?, ?)`
        ).bind(`t-old-${i}`, oldTrashIso, oldTrashIso)
      );
    }
    inserts.push(
      env.DB.prepare(
        `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_address, subject, deleted_at, created_at)
         VALUES (1, 1, 'admin@example.com', 't-fresh', 'inbound', 'fresh@test.dev', 'Fresh', ?, ?)`
      ).bind(recentTrashIso, recentTrashIso)
    );
    inserts.push(
      env.DB.prepare(
        'INSERT INTO audit_logs (actor_user_id, actor_email, action, target, created_at) VALUES (1, ?, ?, ?, ?)'
      ).bind('admin@example.com', 'old.action', 'target', oldAuditIso)
    );
    inserts.push(
      env.DB.prepare(
        'INSERT INTO audit_logs (actor_user_id, actor_email, action, target, created_at) VALUES (1, ?, ?, ?, ?)'
      ).bind('admin@example.com', 'recent.action', 'target', recentAuditIso)
    );
    await env.DB.batch(inserts);

    const controller = {
      cron: '0 3 * * *',
      scheduledTime: Date.now(),
      noRetry() {}
    } as unknown as ScheduledController;

    await worker.scheduled(controller, env);

    const remainingTrash = await env.DB.prepare('SELECT subject FROM emails WHERE deleted_at IS NOT NULL').all<{
      subject: string;
    }>();
    expect(remainingTrash.results).toEqual([{ subject: 'Fresh' }]);

    const remainingAudits = await env.DB.prepare('SELECT action FROM audit_logs ORDER BY id ASC').all<{
      action: string;
    }>();
    expect(remainingAudits.results).toEqual([{ action: 'recent.action' }]);
  });

  it('rejects public_api JWTs on session endpoints, restricts unsigned proxy/image to avatar hosts, and fails closed on explicit translate provider', async () => {
    const { createApp } = await import('../src/routes/api.ts');
    const { generatePublicApiToken } = await import('../src/services/public-api.ts');
    const { translateEmailById } = await import('../src/services/translate.ts');
    const { ingestInboundEmail } = await import('../src/services/message.ts');
    const { updateSystemConfig } = await import('../src/services/admin.ts');

    const env = makeEnv();
    await ensureSeeded(env);
    const app = createApp();

    // 1. public_api token cannot access interactive /api/me/profile
    const pub = await generatePublicApiToken(env, { email: 'admin@example.com', password: 'admin123456' });
    const deniedSession = await app.request('http://relay.local/api/me/profile', {
      headers: { authorization: `Bearer ${pub.token}` }
    }, env);
    expect(deniedSession.status).toBe(401);

    // 2. Normal login with lowercase "bearer" prefix works and /api/* sets Cache-Control: no-store
    const loginRes = await app.request('http://relay.local/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'admin123456' })
    }, env);
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get('cache-control')).toBe('no-store');
    const { token } = (await loginRes.json()) as { token: string };

    const profileLowerBearer = await app.request('http://relay.local/api/me/profile', {
      headers: { authorization: `bearer ${token}` }
    }, env);
    expect(profileLowerBearer.status).toBe(200);

    // 3. Unsigned session-authenticated proxy/image blocks arbitrary external host with 403
    const arbitraryProxy = await app.request(
      `http://relay.local/api/proxy/image?url=${encodeURIComponent('https://evil.example.org/track.png')}`,
      { headers: { authorization: `Bearer ${token}` } },
      env
    );
    expect(arbitraryProxy.status).toBe(403);

    // 4. Explicit translateProvider='openai' fails closed (502 TRANSLATE_UNAVAILABLE) instead of falling back to free MT
    await updateSystemConfig(env, { translateProvider: 'openai', translateOpenaiApiKey: '' });
    const inb = await ingestInboundEmail(env, {
      toAddress: 'admin@example.com',
      fromAddress: 'a@external.test',
      subject: 'Hello world',
      textBody: 'Please verify your account.'
    });
    expect(inb.accepted).toBe(true);
    if (!inb.accepted) return;

    let freeMtCalled = false;
    await expect(
      translateEmailById(env.DB, 1, 'admin', inb.email.id, {
        force: true,
        targetLang: 'zh-CN',
        env,
        fetcher: async () => {
          freeMtCalled = true;
          return Response.json({ responseStatus: 200, responseData: { translatedText: 'should not happen' } });
        }
      })
    ).rejects.toMatchObject({ status: 502, code: 'TRANSLATE_UNAVAILABLE' });
    expect(freeMtCalled).toBe(false);

    // 5. listEmails returns deduplicated avatars map and skips redundant counts when offset > 0
    const listRes = await app.request('http://relay.local/api/emails?folder=unified&offset=10', {
      headers: { authorization: `Bearer ${token}` }
    }, env);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { avatars: Record<string, string>; counts: { unreadCount: number } };
    expect(listJson.avatars).toEqual({});
    expect(listJson.counts.unreadCount).toBe(0);
  });
});
