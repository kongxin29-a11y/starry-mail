import { describe, expect, it } from 'vitest';
import { createApp } from '../src/routes/api.ts';
import { ensureSeeded } from '../src/db/seed.ts';
import { ingestInboundEmail, purgeExpiredTrash } from '../src/services/message.ts';
import type { Env } from '../src/env.ts';
import { createSqliteD1 } from './sqlite-d1.ts';

function makeTestEnv(overrides?: Partial<Env>): Env {
  return {
    DB: createSqliteD1(),
    DOMAINS: 'example.com,relay.dev',
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD: 'admin123456',
    JWT_SECRET: 'unit-test-jwt-secret',
    BREVO_WEBHOOK_SECRET: 'hook-secret-123',
    SKIP_DEMO_SEED: 'true',
    ...overrides
  };
}

async function reqJson(
  app: ReturnType<typeof createApp>,
  env: Env,
  path: string,
  init?: RequestInit & { json?: unknown; token?: string }
) {
  const headers = new Headers(init?.headers);
  if (init?.token) headers.set('authorization', `Bearer ${init.token}`);
  if (init?.json !== undefined) headers.set('content-type', 'application/json');

  const request = new Request(`http://relay.local${path}`, {
    ...init,
    headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body
  });
  const response = await app.fetch(request, env);
  const data = (await response.json()) as any;
  return { status: response.status, data };
}

describe('RelayMail Worker API integration', () => {
  it('handles bootstrap, auth, invite codes, and unlimited quick-mint aliases', async () => {
    const env = makeTestEnv();
    const app = createApp();

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    expect(login.status).toBe(200);
    const adminToken = login.data.token as string;
    expect(login.data.user.role).toBe('admin');

    // Require invite code for new member signup
    const cfg = await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: { requireInviteCode: true, domains: ['example.com', 'relay.dev'] }
    });
    expect(cfg.status).toBe(200);
    expect(cfg.data.config.requireInviteCode).toBe(true);

    const invite = await reqJson(app, env, '/api/admin/invites', {
      method: 'POST',
      token: adminToken,
      json: { code: 'RELAY-2026', maxUses: 1 }
    });
    expect(invite.status).toBe(201);

    const regWithoutInvite = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'alice', domain: 'relay.dev', password: 'password123' }
    });
    expect(regWithoutInvite.status).toBe(400);

    const reg = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'alice', domain: 'relay.dev', password: 'password123', inviteCode: 'RELAY-2026' }
    });
    expect(reg.status).toBe(201);
    const aliceToken = reg.data.token as string;

    // Mint custom alias and random alias
    const minted1 = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: aliceToken,
      json: { localPart: 'steam', domain: 'example.com', label: 'Gaming' }
    });
    expect(minted1.status).toBe(201);
    expect(minted1.data.alias.address).toBe('steam@example.com');

    const minted2 = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: aliceToken,
      json: { domain: 'relay.dev' }
    });
    expect(minted2.status).toBe(201);
    expect(minted2.data.alias.address).toMatch(/@relay\.dev$/);
  });

  it('ingests inbound emails with OTP extraction, blocks paused aliases, and tracks threads', async () => {
    const env = makeTestEnv();
    const app = createApp();
    await ensureSeeded(env);

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const token = login.data.token as string;

    const aliasRes = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token,
      json: { localPart: 'bank', domain: 'example.com', label: 'Finance' }
    });
    const bankAlias = aliasRes.data.alias;

    // Inbound arrives on active alias -> accepted with OTP
    const res1 = await ingestInboundEmail(env, {
      toAddress: 'bank@example.com',
      fromName: 'Bank Auth',
      fromAddress: 'noreply@bank.test',
      subject: 'Security Alert',
      textBody: 'Your security code is 492817. Do not share.'
    });
    expect(res1.accepted).toBe(true);
    if (res1.accepted) {
      expect(res1.email.otpCode).toBe('492817');
    }

    const otpFolder = await reqJson(app, env, '/api/emails?folder=otp', { token });
    expect(otpFolder.status).toBe(200);
    expect(otpFolder.data.items.some((e: any) => e.otpCode === '492817')).toBe(true);
    expect(otpFolder.data.counts.otpCount).toBe(1);

    // Pause alias -> next inbound must be rejected
    await reqJson(app, env, `/api/aliases/${bankAlias.id}`, {
      method: 'PATCH',
      token,
      json: { status: 'muted' }
    });

    const res2 = await ingestInboundEmail(env, {
      toAddress: 'bank@example.com',
      fromAddress: 'spammer@bad.test',
      subject: 'Spam offer',
      textBody: 'Buy now'
    });
    expect(res2.accepted).toBe(false);
    if (!res2.accepted) {
      expect(res2.reason).toBe('alias_muted');
    }
  });

  it('sends via Brevo API with key failover, batch mode, and processes webhooks', async () => {
    const env = makeTestEnv();
    const brevoPayloads: any[] = [];
    let callCount = 0;

    const mockFetch: typeof fetch = async (_url, init) => {
      callCount++;
      const headers = new Headers(init?.headers);
      brevoPayloads.push({
        apiKey: headers.get('api-key'),
        body: JSON.parse(String(init?.body || '{}'))
      });
      if (callCount === 1) {
        return Response.json({ message: 'Rate limited' }, { status: 429 });
      }
      if (Array.isArray(brevoPayloads.at(-1).body.messageVersions)) {
        return Response.json({ messageIds: ['<batch-1@brevo>', '<batch-2@brevo>'] }, { status: 201 });
      }
      return Response.json({ messageId: '<msg-999@smtp-relay.mailin.fr>' }, { status: 201 });
    };

    const app = createApp({ brevoFetcher: mockFetch });
    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const token = login.data.token as string;

    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token,
      json: { brevoApiKeys: ['key-exhausted', 'key-healthy-backup'] }
    });

    const aliasesRes = await reqJson(app, env, '/api/aliases', { token });
    const primaryAliasId = aliasesRes.data.aliases[0].id as number;

    // Single send -> first key gets 429, failover retries second key -> succeeds
    const sent = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token,
      json: {
        fromAliasId: primaryAliasId,
        to: [{ address: 'user@external.org' }],
        subject: 'Hello via Brevo',
        htmlBody: '<p>Test email</p>'
      }
    });
    expect(sent.status).toBe(201);
    expect(sent.data.messageIds).toEqual(['msg-999@smtp-relay.mailin.fr']);
    expect(brevoPayloads).toHaveLength(2);
    expect(brevoPayloads[0].apiKey).toBe('key-exhausted');
    expect(brevoPayloads[1].apiKey).toBe('key-healthy-backup');

    // Individual batch send -> sends messageVersions
    const batch = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token,
      json: {
        fromAliasId: primaryAliasId,
        to: [{ address: 'a@external.org' }, { address: 'b@external.org' }],
        subject: 'Individual Campaign',
        textBody: 'Hi!',
        mode: 'individual'
      }
    });
    expect(batch.status).toBe(201);
    expect(brevoPayloads.at(-1).body.messageVersions).toHaveLength(2);

    // Webhook updates email status & timeline events
    const badHook = await reqJson(app, env, '/api/webhooks/brevo', {
      method: 'POST',
      json: { event: 'delivered', 'message-id': '<msg-999@smtp-relay.mailin.fr>' }
    });
    expect(badHook.status).toBe(401);

    const okHook = await reqJson(app, env, '/api/webhooks/brevo', {
      method: 'POST',
      headers: { 'x-relay-webhook-secret': 'hook-secret-123' },
      json: {
        event: 'opened',
        'message-id': '<msg-999@smtp-relay.mailin.fr>',
        email: 'user@external.org'
      }
    });
    expect(okHook.status).toBe(200);
    expect(okHook.data.updated).toBe(1);

    const detail = await reqJson(app, env, `/api/emails/${sent.data.email.id}`, { token });
    expect(detail.data.email.status).toBe('opened');
    expect(detail.data.email.events.length).toBeGreaterThanOrEqual(2);
  });

  it('supports Trash soft delete, restore, permanent delete, and 30-day retention purge', async () => {
    const env = makeTestEnv();
    const app = createApp();
    await ensureSeeded(env);

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const token = login.data.token as string;

    const inbound = await ingestInboundEmail(env, {
      toAddress: 'admin@example.com',
      fromAddress: 'news@site.dev',
      subject: 'Recoverable Receipt',
      textBody: 'Receipt #8812'
    });
    expect(inbound.accepted).toBe(true);
    if (!inbound.accepted) return;
    const id = inbound.email.id;

    // Soft delete -> disappears from unified, appears in trash
    await reqJson(app, env, '/api/emails/trash', {
      method: 'POST',
      token,
      json: { ids: [id] }
    });

    const unified1 = await reqJson(app, env, '/api/emails?folder=unified', { token });
    expect(unified1.data.items.some((e: any) => e.id === id)).toBe(false);

    const trash1 = await reqJson(app, env, '/api/emails?folder=trash', { token });
    expect(trash1.data.items.some((e: any) => e.id === id)).toBe(true);

    // Restore -> back to unified
    await reqJson(app, env, '/api/emails/restore', {
      method: 'POST',
      token,
      json: { ids: [id] }
    });

    const unified2 = await reqJson(app, env, '/api/emails?folder=unified', { token });
    expect(unified2.data.items.some((e: any) => e.id === id)).toBe(true);

    // Soft delete again & simulate 35 days old -> purgeExpiredTrash removes it
    await reqJson(app, env, '/api/emails/trash', {
      method: 'POST',
      token,
      json: { ids: [id] }
    });
    const oldDate = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare('UPDATE emails SET deleted_at = ? WHERE id = ?').bind(oldDate, id).run();

    const purged = await purgeExpiredTrash(env.DB, 30);
    expect(purged).toBe(1);
    const trashAfter = await reqJson(app, env, '/api/emails?folder=trash', { token });
    expect(trashAfter.data.items).toHaveLength(0);
  });

  it('enforces RBAC role groups, alias/send quotas, sender ban rules, and extended system config', async () => {
    const env = makeTestEnv();
    const app = createApp();
    await ensureSeeded(env);

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminToken = login.data.token as string;

    const rolesRes = await reqJson(app, env, '/api/admin/roles', { token: adminToken });
    expect(rolesRes.status).toBe(200);
    expect(rolesRes.data.roles.length).toBeGreaterThanOrEqual(3);

    const limitedRole = await reqJson(app, env, '/api/admin/roles', {
      method: 'POST',
      token: adminToken,
      json: {
        name: '限额测试组',
        permissions: ['alias:mint', 'email:trash_restore'],
        maxAliases: 1,
        sendMode: 'ban',
        banPatterns: ['spam.test']
      }
    });
    expect(limitedRole.status).toBe(201);

    const createdUser = await reqJson(app, env, '/api/admin/users', {
      method: 'POST',
      token: adminToken,
      json: {
        localPart: 'bob',
        domain: 'relay.dev',
        password: 'password123',
        roleId: limitedRole.data.role.id
      }
    });
    expect(createdUser.status).toBe(201);

    const bobLogin = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'bob@relay.dev', password: 'password123' }
    });
    const bobToken = bobLogin.data.token as string;
    expect(bobLogin.data.user.roleGroupName).toBe('限额测试组');

    // Bob already has 1 primary alias and maxAliases = 1 -> minting must fail with 403
    const mintBlocked = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: bobToken,
      json: { domain: 'relay.dev' }
    });
    expect(mintBlocked.status).toBe(403);

    // Send disabled by role
    const bobAliases = await reqJson(app, env, '/api/aliases', { token: bobToken });
    const sendBlocked = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: bobToken,
      json: {
        fromAliasId: bobAliases.data.aliases[0].id,
        to: [{ address: 'admin@example.com' }],
        subject: 'Denied'
      }
    });
    expect(sendBlocked.status).toBe(403);

    // Sender interception from spam.test
    const blockedInbound = await ingestInboundEmail(env, {
      toAddress: 'bob@relay.dev',
      fromAddress: 'promo@spam.test',
      subject: 'Spam'
    });
    expect(blockedInbound.accepted).toBe(false);
    if (!blockedInbound.accepted) {
      expect(blockedInbound.reason).toBe('sender_blocked');
    }

    // Extended system settings + analytics
    const sys = await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: {
        otpAutoExtract: false,
        noticeTitle: '维护通知',
        reservedPrefixes: ['admin', 'root', 'vip']
      }
    });
    expect(sys.status).toBe(200);
    expect(sys.data.config.otpAutoExtract).toBe(false);
    expect(sys.data.config.reservedPrefixes).toContain('vip');

    const analytics = await reqJson(app, env, '/api/admin/analytics', { token: adminToken });
    expect(analytics.status).toBe(200);
    expect(analytics.data.analytics.totalUsers).toBeGreaterThanOrEqual(2);
  });

  it('translates English emails into cached bilingual pairs and skips Chinese emails', async () => {
    const env = makeTestEnv();
    let fetchCalls = 0;
    const mockTranslateFetch: typeof fetch = async (url) => {
      fetchCalls++;
      const parsed = new URL(String(url));
      const q = parsed.searchParams.get('q') || '';
      const mapped = q.includes('Security') ? '安全验证' : `中文译文：${q}`;
      return Response.json({ responseStatus: 200, responseData: { translatedText: mapped } });
    };

    const app = createApp({ translateFetcher: mockTranslateFetch });
    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const token = login.data.token as string;

    const inboundEn = await ingestInboundEmail(env, {
      toAddress: 'admin@example.com',
      fromAddress: 'noreply@example.org',
      subject: 'Account Security Verification',
      textBody: 'Please verify your new RelayMail session immediately.'
    });
    expect(inboundEn.accepted).toBe(true);
    if (!inboundEn.accepted) return;

    const first = await reqJson(app, env, `/api/emails/${inboundEn.email.id}/translate`, {
      method: 'POST',
      token
    });
    expect(first.status).toBe(200);
    expect(first.data.skipped).toBe(false);
    expect(first.data.translation.subjectTranslated).toBe('安全验证');
    expect(first.data.translation.pairs).toHaveLength(1);
    expect(first.data.translation.pairs[0].target).toContain('中文译文：');

    // Second call uses DB cache without hitting external fetch
    const callsBeforeCache = fetchCalls;
    const second = await reqJson(app, env, `/api/emails/${inboundEn.email.id}/translate`, {
      method: 'POST',
      token
    });
    expect(second.status).toBe(200);
    expect(fetchCalls).toBe(callsBeforeCache);

    // Pure Chinese email is skipped cleanly when force is false
    const inboundZh = await ingestInboundEmail(env, {
      toAddress: 'admin@example.com',
      fromAddress: 'team@example.cn',
      subject: '系统升级完成通知',
      textBody: '您的全部域名邮箱服务已正常运行。'
    });
    if (!inboundZh.accepted) return;
    const skipped = await reqJson(app, env, `/api/emails/${inboundZh.email.id}/translate`, {
      method: 'POST',
      token
    });
    expect(skipped.status).toBe(200);
    expect(skipped.data.skipped).toBe(true);
  });

  it('detects and translates Japanese, Korean, German, French, and Spanish emails accurately without errors', async () => {
    const env = makeTestEnv();
    const seenPairs: Array<{ q: string; langpair: string }> = [];

    const mockMultiLangFetch: typeof fetch = async (url) => {
      const parsed = new URL(String(url));
      const q = parsed.searchParams.get('q') || '';
      const langpair = parsed.searchParams.get('langpair') || '';
      seenPairs.push({ q, langpair });

      const dict: Record<string, string> = {
        '確認のお願い': '请确认',
        'ログイン認証コードは 482910 です。10分以内に入力してください。': '登录验证码是 482910，请在 10 分钟内输入。',
        '보안 인증': '安全验证',
        '회원님의 인증 번호는 593012입니다. 타인에게 공유하지 마세요.': '您的验证码是 593012，请勿分享给他人。',
        'Bestätigung Ihrer E-Mail-Adresse': '确认您的电子邮件地址',
        'Ihr Bestätigungscode lautet 819204 &amp; ist 10 Minuten gültig.': '您的验证码是 819204 & 有效期为 10 分钟。',
        'Vérification de sécurité': '安全验证',
        'Votre code de vérification est 304918.': '您的验证码是 304918。',
        'Código de verificación': '验证码',
        'Su código de verificación es 672019.': '您的验证码是 672019。'
      };

      const translatedText = dict[q] || `译：${q}`;
      return Response.json({ responseStatus: 200, responseData: { translatedText } });
    };

    const app = createApp({ translateFetcher: mockMultiLangFetch });
    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const token = login.data.token as string;

    const samples = [
      {
        lang: 'ja',
        expectedPair: 'ja|zh-CN',
        subject: '確認のお願い',
        body: 'ログイン認証コードは 482910 です。10分以内に入力してください。',
        expectedSub: '请确认',
        expectedBody: '482910'
      },
      {
        lang: 'ko',
        expectedPair: 'ko|zh-CN',
        subject: '보안 인증',
        body: '회원님의 인증 번호는 593012입니다. 타인에게 공유하지 마세요.',
        expectedSub: '安全验证',
        expectedBody: '593012'
      },
      {
        lang: 'de',
        expectedPair: 'de|zh-CN',
        subject: 'Bestätigung Ihrer E-Mail-Adresse',
        body: 'Ihr Bestätigungscode lautet 819204 &amp; ist 10 Minuten gültig.',
        expectedSub: '确认您的电子邮件地址',
        expectedBody: '有效期为 10 分钟'
      },
      {
        lang: 'fr',
        expectedPair: 'fr|zh-CN',
        subject: 'Vérification de sécurité',
        body: 'Votre code de vérification est 304918.',
        expectedSub: '安全验证',
        expectedBody: '304918'
      },
      {
        lang: 'es',
        expectedPair: 'es|zh-CN',
        subject: 'Código de verificación',
        body: 'Su código de verificación es 672019.',
        expectedSub: '验证码',
        expectedBody: '672019'
      }
    ];

    for (const s of samples) {
      const inbound = await ingestInboundEmail(env, {
        toAddress: 'admin@example.com',
        fromAddress: `${s.lang}@example.org`,
        subject: s.subject,
        textBody: s.body
      });
      expect(inbound.accepted).toBe(true);
      if (!inbound.accepted) continue;

      const tr = await reqJson(app, env, `/api/emails/${inbound.email.id}/translate`, {
        method: 'POST',
        token
      });
      expect(tr.status).toBe(200);
      expect(tr.data.skipped).toBe(false);
      expect(tr.data.translation.subjectTranslated).toBe(s.expectedSub);
      expect(tr.data.translation.pairs[0].target).toContain(s.expectedBody);
      expect(seenPairs.some((p) => p.q === s.subject && p.langpair === s.expectedPair)).toBe(true);
    }
  });

  it('translates emails dynamically into any selected target UI language and skips same-language mail', async () => {
    const env = makeTestEnv();
    const seenPairs: string[] = [];

    const mockTargetFetcher: typeof fetch = async (url) => {
      const parsed = new URL(String(url));
      const langpair = parsed.searchParams.get('langpair') || '';
      const q = parsed.searchParams.get('q') || '';
      seenPairs.push(langpair);
      return Response.json({
        responseStatus: 200,
        responseData: { translatedText: `[${langpair}] ${q}` }
      });
    };

    const app = createApp({ translateFetcher: mockTargetFetcher });
    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const token = login.data.token as string;

    const inboundEn = await ingestInboundEmail(env, {
      toAddress: 'admin@example.com',
      fromAddress: 'security@vendor.com',
      subject: 'Your verification code',
      textBody: 'Please enter code 482910 to verify your account.'
    });
    if (!inboundEn.accepted) return;

    // 1. UI is English -> English email should be skipped cleanly
    const sameEn = await reqJson(app, env, `/api/emails/${inboundEn.email.id}/translate`, {
      method: 'POST',
      token,
      json: { targetLang: 'en' }
    });
    expect(sameEn.status).toBe(200);
    expect(sameEn.data.skipped).toBe(true);

    // 2. UI switched to Japanese -> translates English email to ja
    const toJa = await reqJson(app, env, `/api/emails/${inboundEn.email.id}/translate`, {
      method: 'POST',
      token,
      json: { targetLang: 'ja' }
    });
    expect(toJa.status).toBe(200);
    expect(toJa.data.skipped).toBe(false);
    expect(toJa.data.translation.targetLang).toBe('ja');
    expect(seenPairs.includes('en|ja')).toBe(true);

    // 3. Switching UI again to German invalidates the ja cache & translates to de
    const toDe = await reqJson(app, env, `/api/emails/${inboundEn.email.id}/translate`, {
      method: 'POST',
      token,
      json: { targetLang: 'de' }
    });
    expect(toDe.status).toBe(200);
    expect(toDe.data.skipped).toBe(false);
    expect(toDe.data.translation.targetLang).toBe('de');
    expect(seenPairs.includes('en|de')).toBe(true);

    // 4. Chinese email translates into English when UI is English
    const inboundZh = await ingestInboundEmail(env, {
      toAddress: 'admin@example.com',
      fromAddress: 'notice@service.cn',
      subject: '账户安全通知',
      textBody: '您的新设备已成功登录，请注意账户安全。'
    });
    if (!inboundZh.accepted) return;

    const zhToEn = await reqJson(app, env, `/api/emails/${inboundZh.email.id}/translate`, {
      method: 'POST',
      token,
      json: { targetLang: 'en' }
    });
    expect(zhToEn.status).toBe(200);
    expect(zhToEn.data.skipped).toBe(false);
    expect(zhToEn.data.translation.targetLang).toBe('en');
    expect(seenPairs.includes('zh-CN|en')).toBe(true);
  });

  it('supports invite role binding, custom code, usage history, cleanup, RBAC restrictions, and admin user tools', async () => {
    const env = makeTestEnv();
    const app = createApp();

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminToken = login.data.token as string;

    // Require invite code & enable registration
    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: { requireInviteCode: true, allowRegistration: true, domains: ['example.com', 'relay.dev'] }
    });

    // Create a restricted role group (can't delete aliases, can't translate, can't self-delete, max 2 aliases, count=1 send)
    const createdRole = await reqJson(app, env, '/api/admin/roles', {
      method: 'POST',
      token: adminToken,
      json: {
        name: 'Strict Tester',
        description: 'Limited test role',
        permissions: ['alias:mint', 'email:send'],
        maxAliases: 2,
        sendMode: 'count',
        sendLimit: 1,
        availDomains: ['relay.dev']
      }
    });
    expect(createdRole.status).toBe(201);
    const strictRoleId = createdRole.data.role.id as number;

    // Custom code invite bound to strictRoleId
    const customInvite = await reqJson(app, env, '/api/admin/invites', {
      method: 'POST',
      token: adminToken,
      json: {
        code: 'VIP-2026',
        maxUses: 1,
        roleId: strictRoleId,
        note: 'For tester',
        expiresAt: '2099-12-31T23:59:59.000Z'
      }
    });
    expect(customInvite.status).toBe(201);
    expect(customInvite.data.invite.code).toBe('VIP-2026');
    expect(customInvite.data.invite.roleId).toBe(strictRoleId);
    expect(customInvite.data.invite.roleName).toBe('Strict Tester');

    // Duplicate custom code -> 409
    const dupInvite = await reqJson(app, env, '/api/admin/invites', {
      method: 'POST',
      token: adminToken,
      json: { code: 'vip-2026', maxUses: 1 }
    });
    expect(dupInvite.status).toBe(409);

    // Already-expired invite cannot be used for registration
    const expiredInvite = await reqJson(app, env, '/api/admin/invites', {
      method: 'POST',
      token: adminToken,
      json: {
        code: 'EXPIRED-01',
        maxUses: 5,
        expiresAt: '2000-01-01T00:00:00.000Z'
      }
    });
    expect(expiredInvite.status).toBe(201);

    const regExpired = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: {
        localPart: 'blocked',
        domain: 'relay.dev',
        password: 'password123',
        inviteCode: 'EXPIRED-01'
      }
    });
    expect(regExpired.status).toBe(400);

    // Registration on disallowed domain fails even with valid role-bound invite
    const regWrongDomain = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: {
        localPart: 'tester',
        domain: 'example.com',
        password: 'password123',
        inviteCode: 'VIP-2026'
      }
    });
    expect(regWrongDomain.status).toBe(403);

    // Valid registration on relay.dev receives Strict Tester role
    const regOk = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: {
        localPart: 'tester',
        domain: 'relay.dev',
        password: 'password123',
        name: 'Tester',
        inviteCode: 'VIP-2026'
      }
    });
    expect(regOk.status).toBe(201);
    const userToken = regOk.data.token as string;
    const testerId = regOk.data.user.id as number;
    expect(regOk.data.user.roleId).toBe(strictRoleId);

    // Check invite usage history
    const hist = await reqJson(app, env, `/api/admin/invites/${customInvite.data.invite.id}/history`, {
      token: adminToken
    });
    expect(hist.status).toBe(200);
    expect(hist.data.history.length).toBe(1);
    expect(hist.data.history[0].userEmail).toBe('tester@relay.dev');

    // Cleanup removes exhausted (VIP-2026) and expired (EXPIRED-01) invites
    const freshInvite = await reqJson(app, env, '/api/admin/invites', {
      method: 'POST',
      token: adminToken,
      json: { code: 'ALIVE-99', maxUses: 5 }
    });
    expect(freshInvite.status).toBe(201);

    const cleanup = await reqJson(app, env, '/api/admin/invites/cleanup', {
      method: 'DELETE',
      token: adminToken
    });
    expect(cleanup.status).toBe(200);
    expect(cleanup.data.count).toBe(2);

    const remainingInvites = await reqJson(app, env, '/api/admin/invites', { token: adminToken });
    expect(remainingInvites.data.invites.map((i: any) => i.code)).toEqual(['ALIVE-99']);

    // Mint a second alias for tester@relay.dev, then verify alias:delete is blocked by Strict Tester role
    const minted = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: userToken,
      json: { localPart: 'sub1', domain: 'relay.dev' }
    });
    expect(minted.status).toBe(201);

    const delBlocked = await reqJson(app, env, `/api/aliases/${minted.data.alias.id}`, {
      method: 'DELETE',
      token: userToken
    });
    expect(delBlocked.status).toBe(403);

    // Self-delete blocked by missing user:delete
    const selfDelBlocked = await reqJson(app, env, '/api/me/account', {
      method: 'DELETE',
      token: userToken,
      json: { password: 'password123' }
    });
    expect(selfDelBlocked.status).toBe(403);

    // Deliver inbound email to tester & verify email:translate is blocked by Strict Tester role
    const inbound = await ingestInboundEmail(env, {
      toAddress: 'tester@relay.dev',
      fromAddress: 'hello@external.dev',
      subject: 'Welcome Note',
      textBody: 'Your verification code is 654321.'
    });
    if (!inbound.accepted) return;

    const transBlocked = await reqJson(app, env, `/api/emails/${inbound.email.id}/translate`, {
      method: 'POST',
      token: userToken,
      json: { targetLang: 'zh-CN' }
    });
    expect(transBlocked.status).toBe(403);

    const testerAliases = await reqJson(app, env, '/api/aliases', { token: userToken });
    const primaryAliasId = testerAliases.data.aliases.find((a: any) => a.isPrimary).id as number;

    // Tester sends 1 internal email (hits sendLimit: 1), 2nd is blocked until admin resets send quota
    const send1 = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: userToken,
      json: {
        fromAliasId: primaryAliasId,
        to: [{ address: 'admin@example.com' }],
        subject: 'First Send',
        textBody: 'Hello 1'
      }
    });
    expect(send1.status).toBe(201);

    const send2Blocked = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: userToken,
      json: {
        fromAliasId: primaryAliasId,
        to: [{ address: 'admin@example.com' }],
        subject: 'Second Send',
        textBody: 'Hello 2'
      }
    });
    expect(send2Blocked.status).toBe(403);

    const resetQuota = await reqJson(app, env, `/api/admin/users/${testerId}/reset-send`, {
      method: 'POST',
      token: adminToken
    });
    expect(resetQuota.status).toBe(200);

    const sendAfterReset = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: userToken,
      json: {
        fromAliasId: primaryAliasId,
        to: [{ address: 'admin@example.com' }],
        subject: 'Send After Reset',
        textBody: 'Hello 3'
      }
    });
    expect(sendAfterReset.status).toBe(201);

    // Admin inspects user stats, lists aliases, and removes non-primary alias
    const usersRes = await reqJson(app, env, '/api/admin/users?sort=asc', { token: adminToken });
    expect(usersRes.status).toBe(200);
    const testerSummary = usersRes.data.users.find((u: any) => u.id === testerId);
    expect(testerSummary.aliasCount).toBe(2);
    expect(testerSummary.inboundCount).toBe(1);
    expect(testerSummary.outboundCount).toBe(2);

    const userAliases = await reqJson(app, env, `/api/admin/users/${testerId}/aliases`, { token: adminToken });
    expect(userAliases.status).toBe(200);
    expect(userAliases.data.aliases.length).toBe(2);

    const delAliasAdmin = await reqJson(
      app,
      env,
      `/api/admin/users/${testerId}/aliases/${minted.data.alias.id}`,
      { method: 'DELETE', token: adminToken }
    );
    expect(delAliasAdmin.status).toBe(200);

    // Batch delete removes tester user
    const batchDel = await reqJson(app, env, '/api/admin/users/batch-delete', {
      method: 'POST',
      token: adminToken,
      json: { ids: [testerId] }
    });
    expect(batchDel.status).toBe(200);
    expect(batchDel.data.deleted).toBe(1);
  });

  it('exposes regular users minted-alias inbound and outbound mail to admin in folder=all with filters and owner metadata', async () => {
    const env = makeTestEnv();
    const brevoFetch: typeof fetch = async () =>
      Response.json({ messageId: '<member-outbound@brevo>' }, { status: 201 });
    const app = createApp({ brevoFetcher: brevoFetch });

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminToken = login.data.token as string;

    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: { allowRegistration: true, requireInviteCode: false, domains: ['example.com', 'relay.dev'], brevoApiKeys: ['k1'] }
    });

    const regMember = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'member1', domain: 'relay.dev', password: 'password123', name: 'Regular Member' }
    });
    expect(regMember.status).toBe(201);
    const memberToken = regMember.data.token as string;
    const memberId = regMember.data.user.id as number;

    // Regular member creates a custom alias and sends + receives mail on it
    const aliasRes = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: memberToken,
      json: { localPart: 'shopbox', domain: 'example.com' }
    });
    expect(aliasRes.status).toBe(201);
    const shopAlias = aliasRes.data.alias;

    const sentRes = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: memberToken,
      json: {
        fromAliasId: shopAlias.id,
        to: [{ address: 'vendor@external.test' }],
        subject: 'Order Inquiry from Member',
        textBody: 'Please send tracking number.'
      }
    });
    expect(sentRes.status).toBe(201);

    const inboundRes = await ingestInboundEmail(env, {
      toAddress: 'shopbox@example.com',
      fromAddress: 'support@external.test',
      subject: 'Reply to Order Inquiry',
      textBody: 'Your tracking number is 789456.'
    });
    expect(inboundRes.accepted).toBe(true);
    if (!inboundRes.accepted) return;

    // Non-admin cannot view folder=all
    const forbidden = await reqJson(app, env, '/api/emails?folder=all', { token: memberToken });
    expect(forbidden.status).toBe(403);

    // Admin sees both outbound and inbound mails of the member with ownerEmail populated
    const adminAll = await reqJson(app, env, '/api/emails?folder=all', { token: adminToken });
    expect(adminAll.status).toBe(200);
    const memberItems = adminAll.data.items.filter((e: any) => e.userId === memberId);
    expect(memberItems.length).toBe(2);
    expect(memberItems.every((e: any) => e.ownerEmail === 'member1@relay.dev')).toBe(true);
    expect(memberItems.some((e: any) => e.direction === 'outbound' && e.aliasAddress === 'shopbox@example.com')).toBe(true);
    expect(memberItems.some((e: any) => e.direction === 'inbound' && e.aliasAddress === 'shopbox@example.com')).toBe(true);

    // Filters: allType=outbound, allType=inbound, ownerUserId, and search by recipient/owner
    const onlyOut = await reqJson(app, env, `/api/emails?folder=all&allType=outbound&ownerUserId=${memberId}`, {
      token: adminToken
    });
    expect(onlyOut.status).toBe(200);
    expect(onlyOut.data.items.length).toBe(1);
    expect(onlyOut.data.items[0].subject).toBe('Order Inquiry from Member');

    const onlyIn = await reqJson(app, env, `/api/emails?folder=all&allType=inbound&q=${encodeURIComponent('member1@relay.dev')}`, {
      token: adminToken
    });
    expect(onlyIn.status).toBe(200);
    expect(onlyIn.data.items.length).toBe(1);
    expect(onlyIn.data.items[0].subject).toBe('Reply to Order Inquiry');

    const byRecipient = await reqJson(app, env, `/api/emails?folder=all&q=${encodeURIComponent('vendor@external.test')}`, {
      token: adminToken
    });
    expect(byRecipient.status).toBe(200);
    expect(byRecipient.data.items.length).toBe(1);

    // Admin reading member's unread email does NOT mark it read for the member
    const detail = await reqJson(app, env, `/api/emails/${inboundRes.email.id}`, { token: adminToken });
    expect(detail.status).toBe(200);
    expect(detail.data.email.ownerEmail).toBe('member1@relay.dev');
    expect(detail.data.email.isRead).toBe(false);

    // Directory classifies users & self-created aliases with per-alias inbound/outbound counts (admins first, primary mailbox first)
    const dir = await reqJson(app, env, '/api/admin/email-directory', { token: adminToken });
    expect(dir.status).toBe(200);
    expect(dir.data.directory[0].role).toBe('admin');
    expect(dir.data.directory[0].aliases[0].isPrimary).toBe(true);
    const memberDir = dir.data.directory.find((u: any) => u.id === memberId);
    expect(memberDir.role).toBe('member');
    expect(memberDir.aliases[0].isPrimary).toBe(true);
    const customBox = memberDir.aliases.find((a: any) => a.address === 'shopbox@example.com');
    expect(customBox.isPrimary).toBe(false);
    expect(customBox.inboundCount).toBe(1);
    expect(customBox.outboundCount).toBe(1);

    // Filter folder=all by memberOnly, customAliasOnly, and specific aliasId
    const customOnly = await reqJson(
      app,
      env,
      `/api/emails?folder=all&memberOnly=true&customAliasOnly=true&aliasId=${shopAlias.id}`,
      { token: adminToken }
    );
    expect(customOnly.status).toBe(200);
    expect(customOnly.data.items.length).toBe(2);
    expect(customOnly.data.items.every((e: any) => e.ownerRole === 'member' && e.aliasIsPrimary === false)).toBe(true);
  });

  it('supports + subaddressing, catch-all, attachment download, .eml export, Turnstile, TG/Webhook notifications, Brevo diagnostics, and batch cleanup', async () => {
    const env = makeTestEnv();
    const brevoCalls: Array<{ url: string; body: any }> = [];
    const notifyCalls: Array<{ url: string; body: any }> = [];

    const mockBrevo: typeof fetch = async (url, init) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/v3/account')) {
        return Response.json({
          email: 'relay-ops@example.com',
          companyName: 'Relay Corp',
          plan: [{ type: 'free', credits: 280 }]
        });
      }
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : null;
      brevoCalls.push({ url: urlStr, body: parsedBody });
      return Response.json({ messageId: '<diag-msg@brevo>' }, { status: 201 });
    };

    const mockTurnstile: typeof fetch = async (_url, init) => {
      const form = new URLSearchParams(String(init?.body || ''));
      return Response.json({ success: form.get('response') === 'good-ts-token' });
    };

    const mockNotify: typeof fetch = async (url, init) => {
      notifyCalls.push({ url: String(url), body: JSON.parse(String(init?.body || '{}')) });
      return Response.json({ ok: true });
    };

    const app = createApp({
      brevoFetcher: mockBrevo,
      turnstileFetcher: mockTurnstile,
      notificationFetcher: mockNotify
    });

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminToken = login.data.token as string;

    // Configure Brevo keys, catch-all, internalDirectSend, Turnstile, TG, and Webhook
    const cfgRes = await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: {
        domains: ['example.com', 'relay.dev'],
        brevoApiKeys: ['xkeysib-diag-1234567890'],
        allowCatchAll: true,
        internalDirectSend: true,
        registerVerify: 'open',
        loginVerify: 'open',
        addVerify: 'close',
        turnstileSiteKey: 'site-key-1',
        turnstileSecretKey: 'secret-key-1',
        tgBotEnabled: true,
        tgBotToken: 'tg-token-123',
        tgChatId: '-100123456',
        customWebhookEnabled: true,
        customWebhookUrl: 'https://hooks.example.test/inbound',
        customWebhookSecret: 'wh-sec'
      }
    });
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.data.config.allowCatchAll).toBe(true);
    expect(cfgRes.data.config.loginVerify).toBe('open');
    expect(cfgRes.data.config.registerVerify).toBe('open');
    expect(cfgRes.data.config.addVerify).toBe('close');
    expect(cfgRes.data.config.hasTgBotToken).toBe(true);

    // 1. Turnstile gate rejects missing/bad token, passes valid token
    const badLogin = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456', turnstileToken: 'wrong' }
    });
    expect(badLogin.status).toBe(400);

    const goodLogin = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456', turnstileToken: 'good-ts-token' }
    });
    expect(goodLogin.status).toBe(200);

    // 2. + Subaddressing & Catch-All + TG/Webhook notifications
    const plusInbound = await reqJson(app, env, '/api/admin/simulate-inbound', {
      method: 'POST',
      token: adminToken,
      json: {
        toAddress: 'admin+shopping@example.com',
        fromAddress: 'shop@store.test',
        subject: 'Plus Subaddress Receipt',
        textBody: 'Code 112233'
      }
    });
    expect(plusInbound.status).toBe(200);
    expect(plusInbound.data.accepted).toBe(true);
    expect(plusInbound.data.email.userId).toBe(1);
    expect(plusInbound.data.email.aliasAddress).toBe('admin+shopping@example.com');
    expect(notifyCalls.some((c) => c.url.includes('api.telegram.org/bottg-token-123'))).toBe(true);
    expect(notifyCalls.some((c) => c.url === 'https://hooks.example.test/inbound')).toBe(true);

    const catchAllInbound = await reqJson(app, env, '/api/admin/simulate-inbound', {
      method: 'POST',
      token: adminToken,
      json: {
        toAddress: 'unregistered99@example.com',
        fromAddress: 'hello@external.test',
        subject: 'Catch-All Mail',
        textBody: 'Arrived cleanly'
      }
    });
    expect(catchAllInbound.status).toBe(200);
    expect(catchAllInbound.data.accepted).toBe(true);
    expect(catchAllInbound.data.email.userId).toBe(0);

    const nooneList = await reqJson(app, env, '/api/emails?folder=all&allType=noone', { token: adminToken });
    expect(nooneList.status).toBe(200);
    expect(nooneList.data.items.some((e: any) => e.aliasAddress === 'unregistered99@example.com')).toBe(true);

    // 3. Internal direct send skips Brevo even with Brevo key configured + saves downloadable attachment
    const adminAliases = await reqJson(app, env, '/api/aliases', { token: adminToken });
    const adminAliasId = adminAliases.data.aliases[0].id as number;
    const brevoBeforeInternal = brevoCalls.length;
    const internalWithAtt = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: adminToken,
      json: {
        fromAliasId: adminAliasId,
        to: [{ address: 'admin@example.com' }],
        subject: 'Internal Attachment Test',
        textBody: 'See attached',
        attachments: [{ name: 'note.txt', content: btoa('hello attachment') }]
      }
    });
    expect(internalWithAtt.status).toBe(201);
    expect(brevoCalls.length).toBe(brevoBeforeInternal);
    const attMeta = internalWithAtt.data.email.attachments[0];
    expect(attMeta.downloadable).toBe(true);
    expect(typeof attMeta.id).toBe('string');

    // Download attachment & .eml export
    const attResp = await app.fetch(
      new Request(`http://relay.local/api/emails/${internalWithAtt.data.email.id}/attachments/${attMeta.id}?download=1`, {
        headers: { authorization: `Bearer ${adminToken}` }
      }),
      env
    );
    expect(attResp.status).toBe(200);
    expect(await attResp.text()).toBe('hello attachment');

    const emlResp = await app.fetch(
      new Request(`http://relay.local/api/emails/${internalWithAtt.data.email.id}/export`, {
        headers: { authorization: `Bearer ${adminToken}` }
      }),
      env
    );
    expect(emlResp.status).toBe(200);
    const emlText = await emlResp.text();
    expect(emlText).toContain('Subject: Internal Attachment Test');

    // 4. External reply carries In-Reply-To / References headers to Brevo
    const extReply = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: adminToken,
      json: {
        fromAliasId: adminAliasId,
        to: [{ address: 'client@outside.test' }],
        subject: 'Re: Inquiry',
        textBody: 'Reply body',
        inReplyTo: '<orig-1@outside.test>',
        referencesHeader: '<orig-1@outside.test>'
      }
    });
    expect(extReply.status).toBe(201);
    expect(brevoCalls.at(-1)?.body.headers['In-Reply-To']).toBe('<orig-1@outside.test>');

    // 5. Brevo Key Diagnostics + Test Send + Batch Cleanup
    const diagRes = await reqJson(app, env, '/api/admin/brevo/check', {
      method: 'POST',
      token: adminToken,
      json: {}
    });
    expect(diagRes.status).toBe(200);
    expect(diagRes.data.diagnostics[0].valid).toBe(true);
    expect(diagRes.data.diagnostics[0].creditsRemaining).toBe(280);

    const testSend = await reqJson(app, env, '/api/admin/brevo/test-send', {
      method: 'POST',
      token: adminToken,
      json: { fromAddress: 'admin@example.com', toAddress: 'probe@outside.test' }
    });
    expect(testSend.status).toBe(200);
    expect(testSend.data.messageIds).toEqual(['diag-msg@brevo']);

    const cleanupRes = await reqJson(app, env, '/api/admin/emails/cleanup', {
      method: 'POST',
      token: adminToken,
      json: { recipient: 'unregistered99@example.com', matchMode: 'eq' }
    });
    expect(cleanupRes.status).toBe(200);
    expect(cleanupRes.data.deleted).toBe(1);
  }, 15_000);

  it('enforces 3-mode Turnstile rules (reg/login/add), minEmailPrefix, globalBanSenders, and receive/send switches', async () => {
    const env = makeTestEnv();
    await ensureSeeded(env);
    const mockTurnstile: typeof fetch = async (_url, init) => {
      const bodyStr = String(init?.body || '');
      const valid = bodyStr.includes('response=valid-ts');
      return new Response(JSON.stringify({ success: valid }), { status: 200 });
    };
    const app = createApp({ turnstileFetcher: mockTurnstile });

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminToken = login.data.token as string;

    // Configure rule-based Turnstile (1 free attempt per scene), minEmailPrefix=4, globalBanSenders
    const cfg = await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: {
        registerVerify: 'rule',
        registerVerifyCount: 1,
        loginVerify: 'rule',
        loginVerifyCount: 1,
        addVerify: 'rule',
        addVerifyCount: 1,
        turnstileSiteKey: 'site-k',
        turnstileSecretKey: 'secret-k',
        minEmailPrefix: 4,
        globalBanSenders: ['blocked-global.test'],
        forwardEnabled: true,
        forwardEmails: ['ops@forward.test'],
        forwardRuleMode: 'rule',
        forwardRuleEmails: ['member1@example.com']
      }
    });
    expect(cfg.status).toBe(200);
    expect(cfg.data.config.minEmailPrefix).toBe(4);
    expect(cfg.data.config.forwardRuleMode).toBe('rule');

    // Enforce minEmailPrefix on registration (<4 chars rejected)
    const shortReg = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'abc', domain: 'example.com', password: 'password123' }
    });
    expect(shortReg.status).toBe(400);

    // Register #1 succeeds without Turnstile under 'rule' count=1
    const reg1 = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'member1', domain: 'example.com', password: 'password123' }
    });
    expect(reg1.status).toBe(201);
    const memberToken = reg1.data.token as string;

    // Bootstrap now reflects regVerifyOpen=true for this IP
    const bootAfterReg1 = await reqJson(app, env, '/api/bootstrap');
    expect(bootAfterReg1.data.config.regVerifyOpen).toBe(true);
    expect(bootAfterReg1.data.config.addVerifyOpen).toBe(false);

    // Register #2 requires valid Turnstile token
    const reg2Missing = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'member2', domain: 'example.com', password: 'password123' }
    });
    expect(reg2Missing.status).toBe(400);

    const reg2Valid = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'member2', domain: 'example.com', password: 'password123', turnstileToken: 'valid-ts' }
    });
    expect(reg2Valid.status).toBe(201);

    // Mint #1 by member fails if <4 chars, succeeds on >=4 without Turnstile under addVerify='rule' count=1
    const shortMint = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: memberToken,
      json: { localPart: 'xy', domain: 'example.com' }
    });
    expect(shortMint.status).toBe(400);

    const mint1 = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: memberToken,
      json: { localPart: 'shop1', domain: 'example.com' }
    });
    expect(mint1.status).toBe(201);

    // Mint #2 requires Turnstile token
    const mint2Missing = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: memberToken,
      json: { localPart: 'shop2', domain: 'example.com' }
    });
    expect(mint2Missing.status).toBe(400);

    const mint2Valid = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: memberToken,
      json: { localPart: 'shop2', domain: 'example.com', turnstileToken: 'valid-ts' }
    });
    expect(mint2Valid.status).toBe(201);

    // Global sender ban blocks inbound email
    const bannedInbound = await reqJson(app, env, '/api/admin/simulate-inbound', {
      method: 'POST',
      token: adminToken,
      json: {
        toAddress: 'shop1@example.com',
        fromAddress: 'spam@blocked-global.test',
        subject: 'Spam test',
        textBody: 'Spam body'
      }
    });
    expect(bannedInbound.status).toBe(200);
    expect(bannedInbound.data.accepted).toBe(false);
    expect(bannedInbound.data.reason).toBe('sender_blocked');

    // Global receiveEnabled=false & sendEnabled=false block delivery & sending
    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: { receiveEnabled: false, sendEnabled: false }
    });

    const disabledIn = await reqJson(app, env, '/api/admin/simulate-inbound', {
      method: 'POST',
      token: adminToken,
      json: {
        toAddress: 'shop1@example.com',
        fromAddress: 'ok@partner.test',
        subject: 'Paused receive',
        textBody: 'Body'
      }
    });
    expect(disabledIn.status).toBe(200);
    expect(disabledIn.data.accepted).toBe(false);
    expect(disabledIn.data.reason).toBe('receive_disabled');

    const disabledOut = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: adminToken,
      json: { fromAliasId: 1, to: [{ address: 'ok@example.com' }], subject: 'Paused send', textBody: 'Hello' }
    });
    expect(disabledOut.status).toBe(403);

    // Login rule mode: 1st login succeeds without Turnstile, 2nd requires Turnstile
    const login1 = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    expect(login1.status).toBe(200);

    const bootAfterLogin1 = await reqJson(app, env, '/api/bootstrap');
    expect(bootAfterLogin1.data.config.loginVerifyOpen).toBe(true);

    const login2Missing = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    expect(login2Missing.status).toBe(400);

    const login2Valid = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456', turnstileToken: 'valid-ts' }
    });
    expect(login2Valid.status).toBe(200);
  });

  it('classifies inbound spam into dedicated spam folder and supports manual spam/not-spam toggle', async () => {
    const env = makeTestEnv();
    await ensureSeeded(env);
    const app = createApp();

    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const token = login.data.token as string;

    const spamIn = await reqJson(app, env, '/api/admin/simulate-inbound', {
      method: 'POST',
      token,
      json: {
        toAddress: 'admin@example.com',
        fromAddress: 'promo@phish.test',
        subject: 'Claim your free bitcoin prize now',
        textBody: 'Click here for your lottery winner reward'
      }
    });
    expect(spamIn.status).toBe(200);
    expect(spamIn.data.accepted).toBe(true);
    expect(spamIn.data.email.isSpam).toBe(true);

    const spamList = await reqJson(app, env, '/api/emails?folder=spam', { token });
    expect(spamList.status).toBe(200);
    expect(spamList.data.items).toHaveLength(1);
    expect(spamList.data.counts.spamCount).toBe(1);

    const unifiedList = await reqJson(app, env, '/api/emails?folder=unified', { token });
    expect(unifiedList.data.items.some((e: any) => e.id === spamIn.data.email.id)).toBe(false);

    const unmark = await reqJson(app, env, '/api/emails/spam', {
      method: 'POST',
      token,
      json: { ids: [spamIn.data.email.id], isSpam: false }
    });
    expect(unmark.status).toBe(200);

    const unifiedAfter = await reqJson(app, env, '/api/emails?folder=unified', { token });
    expect(unifiedAfter.data.items.some((e: any) => e.id === spamIn.data.email.id)).toBe(true);
    expect(unifiedAfter.data.counts.spamCount).toBe(0);
  });

  it('exposes /api/health, blocks admin password reset, enforces recovery code, and blocks IPv6 SSRF', async () => {
    const app = createApp();
    const env = makeTestEnv();

    const health = await reqJson(app, env, '/api/health');
    expect(health.status).toBe(200);
    expect(health.data.ok).toBe(true);

    const adminReset = await reqJson(app, env, '/api/auth/reset-password', {
      method: 'POST',
      json: { email: 'admin@example.com', code: 'SR-0000-0000', newPassword: 'hacked123' }
    });
    expect(adminReset.status).toBe(403);

    const reg = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'recuser', domain: 'example.com', password: 'password123' }
    });
    expect(reg.status).toBe(201);
    expect(reg.data.recoveryCode).toMatch(/^SR-[A-F0-9]{4}-[A-F0-9]{4}$/);

    const badReset = await reqJson(app, env, '/api/auth/reset-password', {
      method: 'POST',
      json: { email: 'recuser@example.com', code: 'SR-WRONG-CODE', newPassword: 'newpassword123' }
    });
    expect(badReset.status).toBe(400);

    const goodReset = await reqJson(app, env, '/api/auth/reset-password', {
      method: 'POST',
      json: { email: 'recuser@example.com', code: reg.data.recoveryCode, newPassword: 'newpassword123' }
    });
    expect(goodReset.status).toBe(200);

    const ssrfRes = await app.request(
      'https://relay.test/api/proxy/image?url=' + encodeURIComponent('https://[fc00::1]/a.png'),
      {},
      env
    );
    expect(ssrfRes.status).toBe(403);
  });

  it('supports /api/public/emailList with includeBody: false without SQL errors', async () => {
    const env = makeTestEnv();
    const app = createApp();
    const genRes = await reqJson(app, env, '/api/public/genToken', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    expect(genRes.status).toBe(200);
    expect(genRes.data.expiresInSeconds).toBe(7 * 86400);

    const listRes = await reqJson(app, env, '/api/public/emailList', {
      method: 'POST',
      json: { token: genRes.data.token, includeBody: false, limit: 10 }
    });
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.data.items)).toBe(true);

    // Bearer header auth + emailDetail + otp
    const bearerList = await reqJson(app, env, '/api/public/emailList', {
      method: 'POST',
      token: genRes.data.token,
      json: { includeBody: false, limit: 5 }
    });
    expect(bearerList.status).toBe(200);

    const otpRes = await reqJson(app, env, '/api/public/otp', {
      method: 'POST',
      token: genRes.data.token,
      json: { toAddress: 'admin@example.com' }
    });
    expect(otpRes.status).toBe(200);
    expect(otpRes.data.ok).toBe(true);
    expect(otpRes.data).toHaveProperty('otpCode');

    const missingDetail = await reqJson(app, env, '/api/public/emailDetail', {
      method: 'POST',
      token: genRes.data.token,
      json: { id: 999999 }
    });
    expect(missingDetail.status).toBe(404);
  });

  it('supports full-text search via emails_fts with safe LIKE fallback', async () => {
    const env = makeTestEnv();
    const app = createApp();
    const loginRes = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.data.token;

    const simRes = await reqJson(app, env, '/api/admin/simulate-inbound', {
      method: 'POST',
      token,
      json: {
        toAddress: 'admin@example.com',
        fromName: 'Starry Security',
        fromAddress: 'security@starry.test',
        subject: 'FTS5 Verification Token',
        textBody: 'Your unique search token is galaxy9981'
      }
    });
    expect(simRes.status).toBe(200);

    const hit = await reqJson(app, env, '/api/emails?q=galaxy9981', { token });
    expect(hit.status).toBe(200);
    expect(hit.data.items.length).toBeGreaterThanOrEqual(1);
    expect(hit.data.items[0].subject).toContain('FTS5 Verification Token');

    const quoteHit = await reqJson(app, env, '/api/emails?q=' + encodeURIComponent('"FTS5" Verification'), { token });
    expect(quoteHit.status).toBe(200);
    expect(quoteHit.data.items.length).toBeGreaterThanOrEqual(1);
  });

  it('falls back to ResendProvider when Brevo fails', async () => {
    const { BrevoProvider, ResendProvider, dispatchWithFailover } = await import('../src/lib/mail-provider.ts');
    const calls: string[] = [];
    const mockFetch: typeof fetch = async (url) => {
      const urlStr = String(url);
      calls.push(urlStr);
      if (urlStr.includes('api.brevo.com')) {
        return Response.json({ message: 'quota exceeded' }, { status: 429 });
      }
      if (urlStr.includes('api.resend.com')) {
        return Response.json({ id: 'resend-msg-123' }, { status: 200 });
      }
      return Response.json({}, { status: 404 });
    };

    const result = await dispatchWithFailover(
      [new BrevoProvider(['brevo-bad-key']), new ResendProvider(['re_good_key'])],
      {
        sender: { name: 'StarryMail', email: 'admin@example.com' },
        to: [{ address: 'user@external.test' }],
        subject: 'Failover Test',
        textContent: 'Hello via fallback provider'
      },
      mockFetch
    );

    expect(result.provider).toBe('resend');
    expect(result.messageIds).toEqual(['resend-msg-123']);
    expect(calls.some((u) => u.includes('api.brevo.com'))).toBe(true);
    expect(calls.some((u) => u.includes('api.resend.com'))).toBe(true);
  });

  it('supports scoped API keys (valid, wrong scope 403, revoked 401)', async () => {
    const env = makeTestEnv();
    const app = createApp();
    const loginRes = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const jwt = loginRes.data.token;

    const createRes = await reqJson(app, env, '/api/me/api-keys', {
      method: 'POST',
      token: jwt,
      json: { name: 'CI OTP Reader', scopes: ['otp:read'], expiresInDays: 30 }
    });
    expect(createRes.status).toBe(201);
    const plainKey = createRes.data.key.plainKey;
    expect(plainKey.startsWith('sm_live_')).toBe(true);

    // Valid scope -> 200
    const otpOk = await reqJson(app, env, '/api/public/otp', {
      method: 'POST',
      token: plainKey,
      json: { toAddress: 'admin@example.com' }
    });
    expect(otpOk.status).toBe(200);

    // Wrong scope -> 403
    const listDenied = await reqJson(app, env, '/api/public/emailList', {
      method: 'POST',
      token: plainKey,
      json: { includeBody: false, limit: 5 }
    });
    expect(listDenied.status).toBe(403);

    // Revoke -> 401
    const revokeRes = await reqJson(app, env, `/api/me/api-keys/${createRes.data.key.id}`, {
      method: 'DELETE',
      token: jwt
    });
    expect(revokeRes.status).toBe(200);

    const afterRevoke = await reqJson(app, env, '/api/public/otp', {
      method: 'POST',
      token: plainKey,
      json: { toAddress: 'admin@example.com' }
    });
    expect(afterRevoke.status).toBe(401);
  });
});
