import { beforeEach, describe, expect, it } from 'vitest';
import type {
  AdminAnalyticsSummary,
  AdminDirectoryUser,
  AdminUserItem,
  AliasItem,
  BrevoKeyDiagnostic,
  EmailRecord,
  EmailTranslation,
  InviteCodeItem,
  InviteUsageItem,
  RoleGroup,
  SystemConfigPublic,
  UserSummary
} from '@starry-mail/shared';
import { createApp } from '../src/routes/api.ts';
import { ensureSeeded } from '../src/db/seed.ts';
import { ingestInboundEmail, purgeExpiredTrash } from '../src/services/message.ts';
import { resetRateLimitBucketsForTests } from '../src/services/turnstile.ts';
import type { Env } from '../src/env.ts';
import { createSqliteD1 } from './sqlite-d1.ts';

beforeEach(() => {
  resetRateLimitBucketsForTests();
});

function makeTestEnv(overrides?: Partial<Env>): Env {
  return {
    DB: createSqliteD1(),
    DOMAINS: 'example.com,relay.dev',
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD: 'admin123456',
    JWT_SECRET: 'unit-test-jwt-secret',
    BREVO_WEBHOOK_SECRET: 'hook-secret-123',
    ...overrides
  };
}

interface TestApiResponse {
  ok?: boolean;
  code?: string;
  message?: string;
  accepted?: boolean;
  reason?: string;
  count?: number;
  deleted?: number;
  updated?: number;
  skipped?: boolean;
  translated?: boolean;
  provider?: string;
  latencyMs?: number;
  secret: string;
  token: string;
  expiresInSeconds?: number;
  recoveryCode: string;
  messageIds?: string[];
  alias: AliasItem;
  aliases: AliasItem[];
  email: EmailRecord;
  draft: EmailRecord;
  items: EmailRecord[];
  counts: {
    unifiedUnread: number;
    otpCount: number;
    unreadCount: number;
    starredCount: number;
    sentCount: number;
    draftCount: number;
    spamCount: number;
    trashCount: number;
  };
  user: UserSummary;
  users: AdminUserItem[];
  role: RoleGroup;
  roles: RoleGroup[];
  invite: InviteCodeItem;
  invites: InviteCodeItem[];
  history: InviteUsageItem[];
  directory: AdminDirectoryUser[];
  analytics: AdminAnalyticsSummary;
  config: SystemConfigPublic;
  diagnostics: BrevoKeyDiagnostic[];
  checks: Record<string, unknown> & { aiBound?: boolean; dns?: Record<string, boolean> };
  key: { id: number; name: string; keyPrefix?: string; plainKey: string; scopes?: string[] };
  translation: EmailTranslation;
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
  const data = (await response.json()) as TestApiResponse;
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
    expect(otpFolder.data.items.some((e) => e.otpCode === '492817')).toBe(true);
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
    const brevoPayloads: Array<{ url?: string; apiKey?: string | null; body: { messageVersions?: unknown[]; [key: string]: unknown } }> = [];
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
      if (Array.isArray(brevoPayloads.at(-1)?.body.messageVersions)) {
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
    expect(brevoPayloads.at(-1)?.body.messageVersions).toHaveLength(2);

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
    expect(detail.data.email.events?.length ?? 0).toBeGreaterThanOrEqual(2);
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
    if (!inbound.accepted) throw new Error('Expected inbound email to be accepted');
    const id = inbound.email.id;

    // Soft delete -> disappears from unified, appears in trash
    await reqJson(app, env, '/api/emails/trash', {
      method: 'POST',
      token,
      json: { ids: [id] }
    });

    const unified1 = await reqJson(app, env, '/api/emails?folder=unified', { token });
    expect(unified1.data.items.some((e) => e.id === id)).toBe(false);

    const trash1 = await reqJson(app, env, '/api/emails?folder=trash', { token });
    expect(trash1.data.items.some((e) => e.id === id)).toBe(true);

    // Restore -> back to unified
    await reqJson(app, env, '/api/emails/restore', {
      method: 'POST',
      token,
      json: { ids: [id] }
    });

    const unified2 = await reqJson(app, env, '/api/emails?folder=unified', { token });
    expect(unified2.data.items.some((e) => e.id === id)).toBe(true);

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
    expect(inboundZh.accepted).toBe(true);
    if (!inboundZh.accepted) throw new Error('Expected inbound email to be accepted');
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
      if (!inbound.accepted) throw new Error('Expected inbound email to be accepted');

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
    expect(inboundEn.accepted).toBe(true);
    if (!inboundEn.accepted) throw new Error('Expected inbound email to be accepted');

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
    expect(inboundZh.accepted).toBe(true);
    if (!inboundZh.accepted) throw new Error('Expected inbound email to be accepted');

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
      json: { requireInviteCode: true, allowRegister: true, domains: ['example.com', 'relay.dev'] }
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
    expect(remainingInvites.data.invites.map((i) => i.code)).toEqual(['ALIVE-99']);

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
    expect(inbound.accepted).toBe(true);
    if (!inbound.accepted) throw new Error('Expected inbound email to be accepted');

    const transBlocked = await reqJson(app, env, `/api/emails/${inbound.email.id}/translate`, {
      method: 'POST',
      token: userToken,
      json: { targetLang: 'zh-CN' }
    });
    expect(transBlocked.status).toBe(403);

    const testerAliases = await reqJson(app, env, '/api/aliases', { token: userToken });
    const primaryAliasId = testerAliases.data.aliases.find((a) => a.isPrimary)!.id;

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
    const testerSummary = usersRes.data.users.find((u) => u.id === testerId)!;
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
      json: { allowRegister: true, requireInviteCode: false, domains: ['example.com', 'relay.dev'], brevoApiKeys: ['k1'] }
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
    const memberItems = adminAll.data.items.filter((e) => e.userId === memberId);
    expect(memberItems.length).toBe(2);
    expect(memberItems.every((e) => e.ownerEmail === 'member1@relay.dev')).toBe(true);
    expect(memberItems.some((e) => e.direction === 'outbound' && e.aliasAddress === 'shopbox@example.com')).toBe(true);
    expect(memberItems.some((e) => e.direction === 'inbound' && e.aliasAddress === 'shopbox@example.com')).toBe(true);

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
    const memberDir = dir.data.directory.find((u) => u.id === memberId)!;
    expect(memberDir.role).toBe('member');
    expect(memberDir.aliases[0].isPrimary).toBe(true);
    const customBox = memberDir.aliases.find((a) => a.address === 'shopbox@example.com')!;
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
    expect(customOnly.data.items.every((e) => e.ownerRole === 'member' && e.aliasIsPrimary === false)).toBe(true);
  });

  it('supports + subaddressing, catch-all, attachment download, .eml export, Turnstile, TG/Webhook notifications, Brevo diagnostics, and batch cleanup', async () => {
    const env = makeTestEnv();
    const brevoCalls: Array<{ url: string; body: { headers?: Record<string, string>; [key: string]: unknown } }> = [];
    const notifyCalls: Array<{ url: string; body: Record<string, unknown> }> = [];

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
        tgBotToken: '123456:ABCdefGHIjklMNOpqrsTUVwxyz1234',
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
    expect(notifyCalls.some((c) => c.url.includes('api.telegram.org/bot123456:ABCdefGHIjklMNOpqrsTUVwxyz1234'))).toBe(true);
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
    expect(nooneList.data.items.some((e) => e.aliasAddress === 'unregistered99@example.com')).toBe(true);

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
    expect(brevoCalls.at(-1)?.body.headers?.['In-Reply-To']).toBe('<orig-1@outside.test>');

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
    expect(unifiedList.data.items.some((e) => e.id === spamIn.data.email.id)).toBe(false);

    const unmark = await reqJson(app, env, '/api/emails/spam', {
      method: 'POST',
      token,
      json: { ids: [spamIn.data.email.id], isSpam: false }
    });
    expect(unmark.status).toBe(200);

    const unifiedAfter = await reqJson(app, env, '/api/emails?folder=unified', { token });
    expect(unifiedAfter.data.items.some((e) => e.id === spamIn.data.email.id)).toBe(true);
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
    expect(adminReset.status).toBe(400);

    const reg = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'recuser', domain: 'example.com', password: 'password123' }
    });
    expect(reg.status).toBe(201);
    expect(reg.data.recoveryCode).toMatch(/^SR-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);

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

    const unauthProxyRes = await app.request(
      'https://relay.test/api/proxy/image?url=' + encodeURIComponent('https://[fc00::1]/a.png'),
      {},
      env
    );
    expect(unauthProxyRes.status).toBe(401);

    const freshLogin = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'recuser@example.com', password: 'newpassword123' }
    });
    expect(freshLogin.status).toBe(200);

    const ssrfRes = await app.request(
      'https://relay.test/api/proxy/image?url=' + encodeURIComponent('https://[fc00::1]/a.png'),
      { headers: { authorization: `Bearer ${freshLogin.data.token}` } },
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

  it('guards against regressions: signed image proxy, Bcc isolation, TOTP lock, and Brevo 400 failover', async () => {
    const { signExternalImagesInHtml } = await import('../src/lib/crypto.ts');
    const { BrevoProvider, ResendProvider, dispatchWithFailover } = await import('../src/lib/mail-provider.ts');

    const env = makeTestEnv();
    const sentPayloads: Array<{ url?: string; body: { messageVersions?: unknown[]; [key: string]: unknown } }> = [];
    const brevoMock: typeof fetch = async (url, init) => {
      sentPayloads.push({ url: String(url), body: JSON.parse(String(init?.body || '{}')) });
      return Response.json({ messageId: '<bcc-test@brevo>' });
    };
    const app = createApp({ brevoFetcher: brevoMock });

    const loginRes = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const jwt = loginRes.data.token as string;

    // 1. Signed image proxy URL accepts valid HMAC signature (for opaque-origin iframe) and rejects tampered
    const signedHtml = await signExternalImagesInHtml(
      '<img src="https://[fc00::1]/secret.png" />',
      env.JWT_SECRET!
    );
    const match = signedHtml.match(/src="([^"]+)"/);
    expect(match?.[1]).toContain('/api/proxy/image?url=');
    // Valid signature passes auth check and hits SSRF guard (403, NOT 401)
    const signedRes = await app.request(`https://relay.test${match![1].replace(/&amp;/g, '&')}`, {}, env);
    expect(signedRes.status).toBe(403);
    // Tampered signature is rejected with 401
    const tamperedRes = await app.request(
      `https://relay.test${match![1].replace(/&amp;/g, '&')}x`,
      {},
      env
    );
    expect(tamperedRes.status).toBe(401);

    // 2. Mixed internal To + external Bcc MUST NOT promote Bcc recipients into To
    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: jwt,
      json: { brevoApiKeys: ['xkeysib-test-bcc'] }
    });
    const aliasesRes = await reqJson(app, env, '/api/aliases', { token: jwt });
    const primaryAlias = aliasesRes.data.aliases[0];
    const bccSend = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: jwt,
      json: {
        fromAliasId: primaryAlias.id,
        to: [{ address: primaryAlias.address }],
        bcc: [{ address: 'alice@external.test' }, { address: 'bob@external.test' }],
        subject: 'Private Bcc Test',
        textBody: 'Hello privately'
      }
    });
    expect(bccSend.status).toBe(201);
    expect(sentPayloads.length).toBe(1);
    // Uses Brevo individual messageVersions so neither Bcc recipient sees the other and sender gets no self-echo
    expect(Array.isArray(sentPayloads[0].body.messageVersions)).toBe(true);
    expect(sentPayloads[0].body.messageVersions).toEqual([
      { to: [{ email: 'alice@external.test' }] },
      { to: [{ email: 'bob@external.test' }] }
    ]);

    // 3. TOTP setup refuses overwriting active 2FA (409) & disable requires password/code (403)
    const setupRes = await reqJson(app, env, '/api/me/totp/setup', { method: 'POST', token: jwt });
    expect(setupRes.status).toBe(200);
    const computeTotpCode = async (secretBase32: string): Promise<string> => {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      let bits = '';
      for (const ch of secretBase32.toUpperCase()) {
        const idx = alphabet.indexOf(ch);
        if (idx >= 0) bits += idx.toString(2).padStart(5, '0');
      }
      const keyBytes = new Uint8Array(Math.floor(bits.length / 8));
      for (let i = 0; i < keyBytes.length; i++) keyBytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
      const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
      const counter = Math.floor(Date.now() / 1000 / 30);
      const buf = new ArrayBuffer(8);
      const view = new DataView(buf);
      view.setUint32(0, Math.floor(counter / 0x100000000), false);
      view.setUint32(4, counter >>> 0, false);
      const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
      const off = sig[sig.length - 1] & 0x0f;
      const bin =
        ((sig[off] & 0x7f) << 24) |
        ((sig[off + 1] & 0xff) << 16) |
        ((sig[off + 2] & 0xff) << 8) |
        (sig[off + 3] & 0xff);
      return String(bin % 1_000_000).padStart(6, '0');
    };
    const enableRes = await reqJson(app, env, '/api/me/totp/enable', {
      method: 'POST',
      token: jwt,
      json: { code: await computeTotpCode(setupRes.data.secret) }
    });
    expect(enableRes.status).toBe(200);
    const reSetup = await reqJson(app, env, '/api/me/totp/setup', { method: 'POST', token: jwt });
    expect(reSetup.status).toBe(409);
    const badDisable = await reqJson(app, env, '/api/me/totp/disable', {
      method: 'POST',
      token: jwt,
      json: {}
    });
    expect(badDisable.status).toBe(403);
    const okDisable = await reqJson(app, env, '/api/me/totp/disable', {
      method: 'POST',
      token: jwt,
      json: { password: 'admin123456' }
    });
    expect(okDisable.status).toBe(200);

    // 4. Failover does NOT retry Resend on Brevo 400 validation error
    let resendCalled = false;
    const mock400: typeof fetch = async (url) => {
      if (String(url).includes('resend.com')) {
        resendCalled = true;
        return Response.json({ id: 'should-not-run' });
      }
      return Response.json({ message: 'Invalid recipient format' }, { status: 400 });
    };
    await expect(
      dispatchWithFailover(
        [new BrevoProvider(['xkeysib-1']), new ResendProvider(['re_1'])],
        {
          sender: { email: 'a@example.com' },
          to: [{ address: 'bad' }],
          subject: 'Hi',
          textContent: 'Test'
        },
        mock400
      )
    ).rejects.toThrow();
    expect(resendCalled).toBe(false);
  });

  it('enforces full audit security suite: draft IDOR, user:write, unlimited invites, + alias, individual cc/bcc, ban quota, webhook dedup, and TOTP replay', async () => {
    const { BrevoProvider, ResendProvider } = await import('../src/lib/mail-provider.ts');
    const env = makeTestEnv();
    const app = createApp({
      brevoFetcher: async () => Response.json({ messageId: '<audit-msg-1@brevo>' })
    });

    const adminLogin = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminToken = adminLogin.data.token as string;
    const adminAliases = await reqJson(app, env, '/api/aliases', { token: adminToken });
    const adminAliasId = adminAliases.data.aliases[0].id as number;

    const regMember = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'auditbob', domain: 'example.com', password: 'password123' }
    });
    expect(regMember.status).toBe(201);
    const bobToken = regMember.data.token as string;
    const bobAliases = await reqJson(app, env, '/api/aliases', { token: bobToken });
    const bobAliasId = bobAliases.data.aliases[0].id as number;

    // 1. Cross-user draft IDOR blocked (404 DRAFT_NOT_FOUND)
    const adminDraft = await reqJson(app, env, '/api/emails/drafts', {
      method: 'POST',
      token: adminToken,
      json: {
        fromAliasId: adminAliasId,
        to: [{ address: 'secret@example.com' }],
        subject: 'Top Secret Draft',
        textBody: 'Admin confidential'
      }
    });
    expect(adminDraft.status).toBe(200);
    const idorAttempt = await reqJson(app, env, '/api/emails/drafts', {
      method: 'POST',
      token: bobToken,
      json: {
        draftId: adminDraft.data.draft.id,
        fromAliasId: bobAliasId,
        to: [],
        subject: 'hijack'
      }
    });
    expect(idorAttempt.status).toBe(404);
    expect(idorAttempt.data.code).toBe('DRAFT_NOT_FOUND');

    // 2. Non-admin cannot mint user:write API Key (403)
    const badScopeKey = await reqJson(app, env, '/api/me/api-keys', {
      method: 'POST',
      token: bobToken,
      json: { name: 'Bad Escalation', scopes: ['user:write'] }
    });
    expect(badScopeKey.status).toBe(403);

    // 3. Plus subaddress alias hijack prevention + unlimited invite code (maxUses = 0)
    const unlimInvite = await reqJson(app, env, '/api/admin/invites', {
      method: 'POST',
      token: adminToken,
      json: { code: 'UNLIM-00' }
    });
    expect(unlimInvite.status).toBe(201);
    expect(unlimInvite.data.invite.maxUses).toBe(0);
    const u1 = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'unlim1', domain: 'example.com', password: 'password123', inviteCode: 'UNLIM-00' }
    });
    const u2 = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'unlim2', domain: 'example.com', password: 'password123', inviteCode: 'UNLIM-00' }
    });
    expect(u1.status).toBe(201);
    expect(u2.status).toBe(201);
    await reqJson(app, env, '/api/admin/invites/cleanup', { method: 'DELETE', token: adminToken });
    const afterCleanup = await reqJson(app, env, '/api/admin/invites', { token: adminToken });
    expect(afterCleanup.data.invites.some((i) => i.code === 'UNLIM-00' && i.usedCount === 2 && i.maxUses === 0)).toBe(true);

    // 4. User cannot mint + subaddress alias to hijack another user's subaddress
    const plusMint = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: bobToken,
      json: { localPart: 'admin+bank', domain: 'example.com' }
    });
    expect(plusMint.status).toBe(400);
    expect(plusMint.data.code).toBe('INVALID_PREFIX');

    // 5. mode: 'individual' with cc/bcc rejected instead of silently downgrading to shared
    await expect(
      new BrevoProvider(['k1']).send({
        sender: { email: 'a@example.com' },
        to: [{ address: 'u1@external.test' }, { address: 'u2@external.test' }],
        cc: [{ address: 'cc@external.test' }],
        subject: 'No downgrade',
        textContent: 'Body',
        mode: 'individual'
      })
    ).rejects.toThrow();
    await expect(
      new ResendProvider(['re_1']).send({
        sender: { email: 'a@example.com' },
        to: [{ address: 'u1@external.test' }, { address: 'u2@external.test' }],
        bcc: [{ address: 'bcc@external.test' }],
        subject: 'No downgrade',
        textContent: 'Body',
        mode: 'individual'
      })
    ).rejects.toThrow();

    // 6. Banned sender (via envelopeFrom spoof) does NOT consume alias receive_count slot
    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: { globalBanSenders: ['spammer@evil.test'] }
    });
    await env.DB.prepare('UPDATE aliases SET max_receives = 1, receive_count = 0 WHERE id = ?')
      .bind(bobAliasId)
      .run();
    const bannedIn = await ingestInboundEmail(env, {
      toAddress: 'auditbob@example.com',
      envelopeFrom: 'spammer@evil.test',
      fromAddress: 'spoof@trusted.test',
      subject: 'Spoofed spam',
      textBody: 'Blocked'
    });
    expect(bannedIn.accepted).toBe(false);
    const aliasAfterBan = await env.DB.prepare('SELECT receive_count FROM aliases WHERE id = ?')
      .bind(bobAliasId)
      .first<{ receive_count: number }>();
    expect(Number(aliasAfterBan?.receive_count || 0)).toBe(0);
    const legitIn = await ingestInboundEmail(env, {
      toAddress: 'auditbob@example.com',
      fromAddress: 'friend@trusted.test',
      subject: 'Legit msg',
      textBody: 'Allowed'
    });
    expect(legitIn.accepted).toBe(true);
    const overQuotaIn = await ingestInboundEmail(env, {
      toAddress: 'auditbob@example.com',
      fromAddress: 'friend@trusted.test',
      subject: 'Second msg',
      textBody: 'Should be rejected'
    });
    expect(overQuotaIn.accepted).toBe(false);

    // 7. Webhook soft_bounce -> delivered priority & deterministic dedup without item.date
    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: { brevoApiKeys: ['xkeysib-hook-test'] }
    });
    const sentRes = await reqJson(app, env, '/api/emails/send', {
      method: 'POST',
      token: adminToken,
      json: {
        fromAliasId: adminAliasId,
        to: [{ address: 'dest@external.test' }],
        subject: 'Webhook Test',
        textBody: 'Hello'
      }
    });
    expect(sentRes.status).toBe(201);
    const sentId = sentRes.data.email.id as number;
    const hook1 = await reqJson(app, env, '/api/webhooks/brevo', {
      method: 'POST',
      headers: { 'x-starrymail-webhook-secret': env.BREVO_WEBHOOK_SECRET! },
      json: [{ event: 'soft_bounce', 'message-id': 'audit-msg-1@brevo', reason: 'temp' }]
    });
    expect(hook1.status).toBe(200);
    expect(hook1.data.updated).toBe(1);
    // Duplicate retry without date is deduplicated deterministically
    const hookDup = await reqJson(app, env, '/api/webhooks/brevo', {
      method: 'POST',
      headers: { 'x-starrymail-webhook-secret': env.BREVO_WEBHOOK_SECRET! },
      json: [{ event: 'soft_bounce', 'message-id': 'audit-msg-1@brevo', reason: 'temp' }]
    });
    expect(hookDup.data.updated).toBe(0);
    // Later delivered upgrades deferred -> delivered
    const hookDelivered = await reqJson(app, env, '/api/webhooks/brevo', {
      method: 'POST',
      headers: { 'x-starrymail-webhook-secret': env.BREVO_WEBHOOK_SECRET! },
      json: [{ event: 'delivered', 'message-id': 'audit-msg-1@brevo' }]
    });
    expect(hookDelivered.data.updated).toBe(1);
    const emailRow = await env.DB.prepare('SELECT status FROM emails WHERE id = ?')
      .bind(sentId)
      .first<{ status: string }>();
    expect(emailRow?.status).toBe('delivered');

    // 8. TOTP enable + replay rejection within the same 30s step
    const computeTotp = async (secretBase32: string): Promise<string> => {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      let bits = '';
      for (const ch of secretBase32.toUpperCase()) {
        const idx = alphabet.indexOf(ch);
        if (idx >= 0) bits += idx.toString(2).padStart(5, '0');
      }
      const keyBytes = new Uint8Array(Math.floor(bits.length / 8));
      for (let i = 0; i < keyBytes.length; i++) keyBytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
      const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
      const counter = Math.floor(Date.now() / 1000 / 30);
      const buf = new ArrayBuffer(8);
      const view = new DataView(buf);
      view.setUint32(0, Math.floor(counter / 0x100000000), false);
      view.setUint32(4, counter >>> 0, false);
      const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
      const off = sig[sig.length - 1] & 0x0f;
      const bin =
        ((sig[off] & 0x7f) << 24) |
        ((sig[off + 1] & 0xff) << 16) |
        ((sig[off + 2] & 0xff) << 8) |
        (sig[off + 3] & 0xff);
      return String(bin % 1_000_000).padStart(6, '0');
    };
    const totpSetup = await reqJson(app, env, '/api/me/totp/setup', { method: 'POST', token: bobToken });
    expect(totpSetup.status).toBe(200);
    const currentCode = await computeTotp(totpSetup.data.secret);
    const totpEnable = await reqJson(app, env, '/api/me/totp/enable', {
      method: 'POST',
      token: bobToken,
      json: { code: currentCode }
    });
    expect(totpEnable.status).toBe(200);
    const replayLogin = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'auditbob@example.com', password: 'password123', totpCode: currentCode }
    });
    expect(replayLogin.status).toBe(401);
    expect(replayLogin.data.code).toBe('TOTP_REPLAYED');
  });

  it('covers bootstrap allowlist, random alias cap, api_key revocation, recovery-code auth, recovery-email guard, reset lockout, Resend 401->502, and zh-TW vs zh-CN translate', async () => {
    const { ResendProvider } = await import('../src/lib/mail-provider.ts');
    const { translateEmailById } = await import('../src/services/translate.ts');
    const env = makeTestEnv();
    const app = createApp();

    // 1. Bootstrap allowlist hides sensitive/internal admin metadata (returns safe constants for retention)
    const adminPreLogin = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminPreToken = adminPreLogin.data.token as string;
    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminPreToken,
      json: { reservedPrefixes: ['secretprefix'], trashRetentionDays: 99, auditLogRetentionDays: 42 }
    });
    const boot = await reqJson(app, env, '/api/bootstrap');
    expect(boot.status).toBe(200);
    expect(boot.data.config.reservedPrefixes).toEqual([]);
    expect(boot.data.config.hasBrevoApiKey).toBe(false);
    expect(boot.data.config.trashRetentionDays).toBe(30);
    expect(boot.data.config.auditLogRetentionDays).toBe(7);
    expect(boot.data.config.hasTurnstileSecret).toBe(false);

    const adminToken = adminPreToken;

    // 2. recovery-email rejects admin (400 ADMIN_RECOVERY_FORBIDDEN)
    const adminRecEmail = await reqJson(app, env, '/api/me/recovery-email', {
      method: 'PATCH',
      token: adminToken,
      json: { recoveryEmail: 'ext@gmail.com', currentPassword: 'admin123456' }
    });
    expect(adminRecEmail.status).toBe(400);
    expect(adminRecEmail.data.code).toBe('ADMIN_RECOVERY_FORBIDDEN');

    // Register member
    const reg = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      json: { localPart: 'capuser', domain: 'example.com', password: 'password123' }
    });
    expect(reg.status).toBe(201);
    const memberToken = reg.data.token as string;
    const memberId = reg.data.user.id as number;
    const roleRow = await env.DB.prepare('SELECT id FROM role_groups WHERE is_default = 1 LIMIT 1').first<{ id: number }>();

    // 3. Random-prefix mint enforces maxAliases limit
    await env.DB.prepare('UPDATE role_groups SET max_aliases = 2 WHERE id = ?').bind(roleRow!.id).run();
    const mint1 = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: memberToken,
      json: { domain: 'example.com' }
    });
    expect(mint1.status).toBe(201);
    const mintOver = await reqJson(app, env, '/api/aliases', {
      method: 'POST',
      token: memberToken,
      json: { domain: 'example.com' }
    });
    expect(mintOver.status).toBe(403);

    // 4. POST /api/me/recovery-code requires password (400 if omitted)
    const recMissingPwd = await reqJson(app, env, '/api/me/recovery-code', {
      method: 'POST',
      token: memberToken,
      json: {}
    });
    expect(recMissingPwd.status).toBe(400);
    const recOk = await reqJson(app, env, '/api/me/recovery-code', {
      method: 'POST',
      token: memberToken,
      json: { password: 'password123' }
    });
    expect(recOk.status).toBe(200);
    const recoveryCode = recOk.data.recoveryCode as string;

    // 5. totp/disable atomically consumes recovery_code_hash
    const totpSetup = await reqJson(app, env, '/api/me/totp/setup', { method: 'POST', token: memberToken });
    expect(totpSetup.status).toBe(200);
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = '';
    for (const ch of String(totpSetup.data.secret).toUpperCase()) {
      const idx = alphabet.indexOf(ch);
      if (idx >= 0) bits += idx.toString(2).padStart(5, '0');
    }
    const keyBytes = new Uint8Array(Math.floor(bits.length / 8));
    for (let i = 0; i < keyBytes.length; i++) keyBytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
    const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const counter = Math.floor(Date.now() / 1000 / 30);
    const tbuf = new ArrayBuffer(8);
    const tview = new DataView(tbuf);
    tview.setUint32(0, Math.floor(counter / 0x100000000), false);
    tview.setUint32(4, counter >>> 0, false);
    const tsig = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, tbuf));
    const toff = tsig[tsig.length - 1] & 0x0f;
    const tcode = String(
      (((tsig[toff] & 0x7f) << 24) |
        ((tsig[toff + 1] & 0xff) << 16) |
        ((tsig[toff + 2] & 0xff) << 8) |
        (tsig[toff + 3] & 0xff)) %
        1_000_000
    ).padStart(6, '0');
    const enableTotp = await reqJson(app, env, '/api/me/totp/enable', {
      method: 'POST',
      token: memberToken,
      json: { code: tcode }
    });
    expect(enableTotp.status).toBe(200);
    const disableByRec = await reqJson(app, env, '/api/me/totp/disable', {
      method: 'POST',
      token: memberToken,
      json: { password: 'password123', recoveryCode }
    });
    expect(disableByRec.status).toBe(200);
    const afterConsume = await env.DB.prepare('SELECT recovery_code_hash FROM users WHERE id = ?')
      .bind(memberId)
      .first<{ recovery_code_hash: string }>();
    expect(afterConsume?.recovery_code_hash || '').toBe('');

    // 6. Member recovery-email update invalidates pending password_reset_tokens
    await env.DB.prepare(
      'INSERT INTO password_reset_tokens (user_id, token_hash, attempts, expires_at, created_at) VALUES (?, ?, 0, ?, ?)'
    )
      .bind(memberId, 'fake-hash', new Date(Date.now() + 600_000).toISOString(), new Date().toISOString())
      .run();
    const updRec = await reqJson(app, env, '/api/me/recovery-email', {
      method: 'PATCH',
      token: memberToken,
      json: { recoveryEmail: 'backup@external.org', currentPassword: 'password123' }
    });
    expect(updRec.status).toBe(200);
    const activeTokens = await env.DB.prepare(
      'SELECT COUNT(*) as c FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL'
    )
      .bind(memberId)
      .first<{ c: number }>();
    expect(Number(activeTokens?.c || 0)).toBe(0);

    // 7. Reset-password atomic attempts lockout at 5 wrong guesses
    const { hmacSha256Hex } = await import('../src/lib/crypto.ts');
    const rightHash = await hmacSha256Hex(`reset:${memberId}:654321`, env.JWT_SECRET!);
    await env.DB.prepare(
      'INSERT INTO password_reset_tokens (user_id, token_hash, attempts, expires_at, created_at) VALUES (?, ?, 0, ?, ?)'
    )
      .bind(memberId, rightHash, new Date(Date.now() + 600_000).toISOString(), new Date().toISOString())
      .run();
    for (let i = 0; i < 5; i++) {
      const bad = await reqJson(app, env, '/api/auth/reset-password', {
        method: 'POST',
        json: { email: 'capuser@example.com', code: '000000', newPassword: 'newpassword123' }
      });
      expect(bad.status).toBe(400);
    }
    const rightAfterLock = await reqJson(app, env, '/api/auth/reset-password', {
      method: 'POST',
      json: { email: 'capuser@example.com', code: '654321', newPassword: 'newpassword123' }
    });
    expect(rightAfterLock.status).toBe(400);

    // 8. Admin password reset revokes member api_keys
    const keyRes = await reqJson(app, env, '/api/me/api-keys', {
      method: 'POST',
      token: memberToken,
      json: { name: 'RevokeCheck', scopes: ['otp:read'] }
    });
    expect(keyRes.status).toBe(201);
    const plainKey = keyRes.data.key.plainKey as string;
    const resetByAdmin = await reqJson(app, env, `/api/admin/users/${memberId}`, {
      method: 'PATCH',
      token: adminToken,
      json: { password: 'adminresetpassword' }
    });
    expect(resetByAdmin.status).toBe(200);
    const revokedCheck = await reqJson(app, env, '/api/public/otp', {
      method: 'POST',
      token: plainKey,
      json: { toAddress: 'capuser@example.com' }
    });
    expect(revokedCheck.status).toBe(401);

    // 9. ResendProvider maps invalid API key 401 -> 502
    const mockResend401: typeof fetch = async () =>
      Response.json({ message: 'API key is invalid' }, { status: 401 });
    await expect(
      new ResendProvider(['re_bad']).send(
        {
          sender: { email: 'a@example.com' },
          to: [{ address: 'b@external.test' }],
          subject: 'Hi',
          textContent: 'Test'
        },
        mockResend401
      )
    ).rejects.toMatchObject({ status: 502 });

    // 10. translateEmailById distinguishes zh-TW vs zh-CN even when text contains shared char 入 (輸入/登入)
    const tradIn = await ingestInboundEmail(env, {
      toAddress: 'admin@example.com',
      fromAddress: 'news@example.org',
      subject: '驗證碼通知',
      textBody: '請輸入登入驗證碼 123456。'
    });
    expect(tradIn.accepted).toBe(true);
    if (!tradIn.accepted) throw new Error('Expected inbound email to be accepted');
    const seenLangPairs: string[] = [];
    const mockTranslateFetch: typeof fetch = async (url) => {
      const u = new URL(String(url));
      if (u.hostname.includes('mymemory')) {
        seenLangPairs.push(u.searchParams.get('langpair') || '');
        return Response.json({ responseStatus: 200, responseData: { translatedText: '验证码通知' } });
      }
      return Response.json({}, { status: 500 });
    };
    const trRes = await translateEmailById(env.DB, 1, 'admin', tradIn.email.id, {
      force: true,
      targetLang: 'zh-CN',
      fetcher: mockTranslateFetch
    });
    expect(trRes.skipped).toBe(false);
    expect(seenLangPairs.some((p) => p.startsWith('zh-TW|zh-CN'))).toBe(true);

    // 11. /api/admin/config returns unredacted real D1 config (unlike /api/bootstrap allowlist)
    const fullAdminCfg = await reqJson(app, env, '/api/admin/config', { token: adminToken });
    expect(fullAdminCfg.status).toBe(200);
    expect(fullAdminCfg.data.config.reservedPrefixes).toEqual(['secretprefix']);
    expect(fullAdminCfg.data.config.trashRetentionDays).toBe(99);
    expect(fullAdminCfg.data.config.auditLogRetentionDays).toBe(42);
  });

  it('guards webhook payload size, prototype event lookup, and uncertain upstream 504 no-failover', async () => {
    const { BrevoProvider, ResendProvider, dispatchWithFailover } = await import('../src/lib/mail-provider.ts');
    const env = makeTestEnv();
    const app = createApp();

    // Oversized webhook body rejected with 413 before parsing
    const hugeBody = 'a'.repeat(520 * 1024);
    const bigWebhookRes = await app.fetch(
      new Request('http://relay.local/api/webhooks/brevo', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-starrymail-webhook-secret': env.BREVO_WEBHOOK_SECRET!
        },
        body: hugeBody
      }),
      env
    );
    expect(bigWebhookRes.status).toBe(413);

    // Prototype key "toString" does not match EVENT_STATUS_MAP
    const protoHook = await reqJson(app, env, '/api/webhooks/brevo', {
      method: 'POST',
      headers: { 'x-starrymail-webhook-secret': env.BREVO_WEBHOOK_SECRET! },
      json: [{ event: 'toString', 'message-id': 'nonexistent@brevo' }]
    });
    expect(protoHook.status).toBe(200);
    expect(protoHook.data.updated).toBe(0);

    // Timeout / HTTP 500 on Brevo returns 504 UNCERTAIN and refuses Resend failover
    let resendCalled = false;
    const mock500: typeof fetch = async (url) => {
      if (String(url).includes('resend.com')) {
        resendCalled = true;
        return Response.json({ id: 'should-not-run' });
      }
      return Response.json({ message: 'Upstream 502' }, { status: 502 });
    };
    await expect(
      dispatchWithFailover(
        [new BrevoProvider(['xkeysib-1']), new ResendProvider(['re_1'])],
        {
          sender: { email: 'a@example.com' },
          to: [{ address: 'user@external.test' }],
          subject: 'Hi',
          textContent: 'Body'
        },
        mock500
      )
    ).rejects.toMatchObject({ status: 504, code: 'BREVO_SEND_UNCERTAIN' });
    expect(resendCalled).toBe(false);
  });

  it('supports Cloudflare Rate Limiting bindings, D1 AES-GCM KEK encryption, encrypted TOTP secret, and pure Cookie auth', async () => {
    const { decryptSettingValue, ENCRYPTED_SETTING_PREFIX } = await import('../src/lib/crypto.ts');
    const { getSettingsMap } = await import('../src/services/settings-repo.ts');

    // 1. Cloudflare Rate Limiting Binding
    let rateLimiterCalls = 0;
    const denyEnv = makeTestEnv({
      RATE_LIMIT_AUTH: {
        limit: async () => {
          rateLimiterCalls += 1;
          return { success: false };
        }
      }
    });
    const app = createApp();
    const limitedLogin = await reqJson(app, denyEnv, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    expect(limitedLogin.status).toBe(429);
    expect(limitedLogin.data.code).toBe('RATE_LIMITED');
    expect(rateLimiterCalls).toBe(1);

    // 2. Pure HttpOnly Cookie session authentication + Logout clearing cookie
    const env = makeTestEnv({ SETTINGS_KEK: 'static-kek-secret-for-d1-aes-gcm-32bytes!' });
    const loginRaw = await app.fetch(
      new Request('http://relay.local/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'admin@example.com', password: 'admin123456' })
      }),
      env
    );
    expect(loginRaw.status).toBe(200);
    const setCookie = loginRaw.headers.get('set-cookie') || '';
    expect(setCookie).toContain('starrymail_session=');
    expect(setCookie).toContain('HttpOnly');
    const cookiePair = setCookie.split(';')[0];

    const profileViaCookie = await app.fetch(
      new Request('http://relay.local/api/me/profile', {
        headers: { cookie: cookiePair }
      }),
      env
    );
    expect(profileViaCookie.status).toBe(200);
    const profileJson = (await profileViaCookie.json()) as { user: UserSummary };
    expect(profileJson.user.email).toBe('admin@example.com');

    // 3. D1 AES-GCM static KEK encryption for sensitive settings
    const saveCfgRes = await app.fetch(
      new Request('http://relay.local/api/admin/config', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', origin: 'http://relay.local', cookie: cookiePair },
        body: JSON.stringify({
          defaultLang: 'en',
          brevoApiKeys: ['xkeysib-secret-1234567890'],
          resendApiKey: 're_secret_abcdefg12345',
          turnstileSecretKey: '0x4AAAAAA_turnstile_secret',
          tgBotToken: '12345678:ABCDEFGHIJKLMNOPQRSTUVWXYZ1234',
          customWebhookSecret: 'whsec_custom_987654'
        })
      }),
      env
    );
    expect(saveCfgRes.status).toBe(200);
    const savedCfgJson = (await saveCfgRes.json()) as { config: SystemConfigPublic };
    expect(savedCfgJson.config.hasBrevoApiKey).toBe(true);
    expect(savedCfgJson.config.hasResendApiKey).toBe(true);
    expect(savedCfgJson.config.defaultLang).toBe('en');
    const bootAfterDefaultLang = await reqJson(app, env, '/api/bootstrap');
    expect(bootAfterDefaultLang.data.config.defaultLang).toBe('en');

    // Raw D1 rows must contain encrypted enc:v1: envelopes, never plaintext secrets
    const rawRows = await env.DB.prepare(
      `SELECT key, value FROM system_settings WHERE key IN (
        'brevo_api_keys_json', 'resend_api_key', 'turnstile_secret_key',
        'tg_bot_token', 'custom_webhook_secret'
      )`
    ).all<{ key: string; value: string }>();
    expect(rawRows.results.length).toBe(5);
    for (const row of rawRows.results) {
      expect(row.value.startsWith(ENCRYPTED_SETTING_PREFIX)).toBe(true);
    }
    const decryptedMap = await getSettingsMap(env);
    expect(JSON.parse(decryptedMap.brevo_api_keys_json)).toEqual(['xkeysib-secret-1234567890']);
    expect(decryptedMap.resend_api_key).toBe('re_secret_abcdefg12345');
    // AAD mismatch across keys must fail decryption
    const encryptedResend = rawRows.results.find((r) => r.key === 'resend_api_key')!.value;
    expect(await decryptSettingValue(encryptedResend, env.SETTINGS_KEK!, 'tg_bot_token')).toBe('');

    // KEK rotation + malformed ciphertext safety + encrypted TOTP secret
    expect(await decryptSettingValue('enc:v1:!!!bad!!!:@@@', env.SETTINGS_KEK!, 'resend_api_key')).toBe('');
    const rotatedEnv = makeTestEnv({
      SETTINGS_KEK: 'brand-new-kek-secret-v2!',
      SETTINGS_KEK_PREVIOUS: env.SETTINGS_KEK,
      DB: env.DB
    });
    const rotatedMap = await getSettingsMap(rotatedEnv);
    expect(rotatedMap.resend_api_key).toBe('re_secret_abcdefg12345');

    // User totp_secret is AES-GCM encrypted at rest in users table
    const totpSetupRes = await app.fetch(
      new Request('http://relay.local/api/me/totp/setup', {
        method: 'POST',
        headers: { origin: 'http://relay.local', cookie: cookiePair }
      }),
      env
    );
    expect(totpSetupRes.status).toBe(200);
    const rawTotpRow = await env.DB.prepare('SELECT totp_secret FROM users WHERE id = 1').first<{
      totp_secret: string;
    }>();
    expect(rawTotpRow?.totp_secret.startsWith(ENCRYPTED_SETTING_PREFIX)).toBe(true);

    // Logout clears HttpOnly cookie
    const logoutRaw = await app.fetch(
      new Request('http://relay.local/api/auth/logout', {
        method: 'POST',
        headers: { cookie: cookiePair }
      }),
      env
    );
    expect(logoutRaw.status).toBe(200);
    expect(logoutRaw.headers.get('set-cookie') || '').toContain('Max-Age=0');
  });

  it('protects brand terms, supports OpenAI/DeepL/Workers AI translation, and encrypts translation keys with SSRF guard', async () => {
    const {
      isTermOnlyText,
      restoreMistranslatedBrands,
      translateViaDeepL,
      translateViaOpenAiCompatible,
      translateViaWorkersAi
    } = await import('../src/services/translate-providers.ts');
    const { translateEmailById } = await import('../src/services/translate.ts');
    const { ingestInboundEmail } = await import('../src/services/message.ts');
    const { ENCRYPTED_SETTING_PREFIX } = await import('../src/lib/crypto.ts');

    // 1. Post-MT brand restoration preserves Claude & Anthropic without placeholder tokens
    expect(isTermOnlyText('Anthropic, PBC')).toBe(true);
    expect(isTermOnlyText('Sign in to Claude')).toBe(false);
    expect(restoreMistranslatedBrands('Sign in to Claude', '登录到克劳德', 'zh-CN')).toBe('登录 Claude');
    expect(restoreMistranslatedBrands('Need a hand? Contact Anthropic Support.', '需要帮忙吗？联系人类支持。', 'zh-CN')).toBe(
      '需要帮忙吗？联系 Anthropic 支持。'
    );
    expect(restoreMistranslatedBrands('Sign in to Claude', '登录到SM SM0⟧', 'zh-CN')).toBe('登录到');
    expect(restoreMistranslatedBrands('Anthropic, PBC', '人类,PBC', 'zh-CN')).toBe('Anthropic, PBC');

    // 2. OpenAI-compatible whole-email JSON-array context translation
    let openaiEndpoint = '';
    const mockOpenAiFetch: typeof fetch = async (url, init) => {
      openaiEndpoint = String(url);
      const body = JSON.parse(String(init?.body || '{}')) as { model?: string; messages?: Array<{ content: string }> };
      expect(body.model).toBe('gpt-4o-mini');
      return Response.json({
        choices: [
          {
            message: {
              content: '```json\n["登录 Claude", "Anthropic, PBC"]\n```'
            }
          }
        ]
      });
    };
    const openaiMap = await translateViaOpenAiCompatible(
      ['Sign in to Claude', 'Anthropic, PBC'],
      'zh-CN',
      { baseUrl: 'https://api.example.com/v1', model: 'gpt-4o-mini', apiKey: 'sk-test-123' },
      mockOpenAiFetch
    );
    expect(openaiEndpoint).toBe('https://api.example.com/v1/chat/completions');
    expect(openaiMap?.get('Sign in to Claude')).toBe('登录 Claude');
    expect(openaiMap?.get('Anthropic, PBC')).toBe('Anthropic, PBC');

    // SSRF guard blocks non-HTTPS and private endpoints
    const blocked = await translateViaOpenAiCompatible(
      ['Hello'],
      'zh-CN',
      { baseUrl: 'http://127.0.0.1:8080/v1', apiKey: 'sk-test' },
      mockOpenAiFetch
    );
    expect(blocked).toBeNull();

    // 3. DeepL routes :fx keys to api-free.deepl.com and pro keys to api.deepl.com
    const seenDeepLHosts: string[] = [];
    const mockDeepLFetch: typeof fetch = async (url) => {
      seenDeepLHosts.push(new URL(String(url)).hostname);
      return Response.json({ translations: [{ text: '你好世界' }] });
    };
    const dlFree = await translateViaDeepL(['Hello world'], 'zh-CN', 'key-123:fx', mockDeepLFetch);
    const dlPro = await translateViaDeepL(['Hello world'], 'zh-CN', 'key-pro-123', mockDeepLFetch);
    expect(seenDeepLHosts).toEqual(['api-free.deepl.com', 'api.deepl.com']);
    expect(dlFree?.get('Hello world')).toBe('你好世界');
    expect(dlPro?.get('Hello world')).toBe('你好世界');

    // 4. Workers AI whole-email context JSON-array translation
    let aiModel = '';
    const mockAi = {
      run: async (model: string) => {
        aiModel = model;
        return { response: '["欢迎使用 Claude", "点击下方按钮登录"]' };
      }
    };
    const aiMap = await translateViaWorkersAi(['Welcome to Claude', 'Click below to sign in'], 'zh-CN', mockAi);
    expect(aiModel).toBe('@cf/meta/llama-3.1-8b-instruct-fast');
    expect(aiMap?.get('Welcome to Claude')).toBe('欢迎使用 Claude');

    // 5. Admin config encrypts translation API keys, rejects unsafe Base URL, and keeps secrets out of bootstrap
    const env = makeTestEnv({ SETTINGS_KEK: 'test-translate-kek-secret-32b!!', AI: mockAi });
    const app = createApp();
    await ensureSeeded(env);
    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    expect(login.status).toBe(200);
    const adminToken = login.data.token as string;

    const badUrlRes = await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: { translateOpenaiBaseUrl: 'http://10.0.0.1/v1' }
    });
    expect(badUrlRes.status).toBe(400);

    const saveRes = await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: {
        translateProvider: 'workers_ai',
        translateOpenaiBaseUrl: 'https://api.openai.com/v1',
        translateOpenaiModel: 'gpt-4o-mini',
        translateOpenaiApiKey: 'sk-translate-secret-key',
        translateDeeplApiKey: 'deepl-secret-key:fx'
      }
    });
    expect(saveRes.status).toBe(200);
    expect(saveRes.data.config.translateProvider).toBe('workers_ai');
    expect(saveRes.data.config.hasTranslateOpenaiKey).toBe(true);
    expect(saveRes.data.config.hasTranslateDeeplKey).toBe(true);

    const rawKeyRows = await env.DB.prepare(
      `SELECT key, value FROM system_settings WHERE key IN ('translate_openai_api_key', 'translate_deepl_api_key')`
    ).all<{ key: string; value: string }>();
    expect(rawKeyRows.results.length).toBe(2);
    for (const row of rawKeyRows.results) {
      expect(row.value.startsWith(ENCRYPTED_SETTING_PREFIX)).toBe(true);
    }

    const boot = await reqJson(app, env, '/api/bootstrap');
    expect(boot.status).toBe(200);
    expect(boot.data.config.hasTranslateOpenaiKey).toBeUndefined();
    expect(boot.data.config.hasTranslateDeeplKey).toBeUndefined();
    expect(boot.data.config.translateOpenaiBaseUrl).toBeUndefined();

    // 6. translateEmailById uses Workers AI binding when configured
    const inbound = await ingestInboundEmail(env, {
      toAddress: 'admin@example.com',
      fromAddress: 'no-reply@mail.anthropic.com',
      subject: 'Welcome to Claude',
      textBody: 'Click below to sign in'
    });
    expect(inbound.accepted).toBe(true);
    if (!inbound.accepted) throw new Error('Expected inbound email to be accepted');
    const trRes = await translateEmailById(env.DB, 1, 'admin', inbound.email.id, {
      force: true,
      targetLang: 'zh-CN',
      env
    });
    expect(trRes.skipped).toBe(false);
    expect(trRes.translation?.provider).toBe('workers-ai');
    expect(trRes.translation?.subjectTranslated).toBe('欢迎使用 Claude');
  });

  it('hardens CSS proxy single-quote escaping, exact domain blacklist matching, autoTranslate default, translate chunking, and admin translate test', async () => {
    const { signExternalImagesInHtml } = await import('../src/lib/crypto.ts');
    const { isSenderBlockedByPatterns } = await import('../src/services/rbac.ts');
    const { getBootstrapConfig, getPublicConfig } = await import('../src/services/settings-repo.ts');
    const { translateViaDeepL, translateViaWorkersAi } = await import('../src/services/translate-providers.ts');

    // 1. CSS url('...') single quotes must be percent-encoded so URLs cannot break out
    const signedHtml = await signExternalImagesInHtml(
      `<div style="background:url('https://example.com/a\\'b.png')"></div><div style="background:url(&quot;https://example.com/x'y.png&quot;)"></div>`,
      'test-secret'
    );
    expect(signedHtml).not.toContain("x'y.png");
    expect(signedHtml).toContain('x%27y.png');

    // 2. Blacklist matches exact email / exact domain / subdomain, not unrelated substrings
    expect(isSenderBlockedByPatterns('spam@me.com', ['me.com'])).toBe(true);
    expect(isSenderBlockedByPatterns('spam@sub.me.com', ['me.com'])).toBe(true);
    expect(isSenderBlockedByPatterns('user@acme.com', ['me.com'])).toBe(false);
    expect(isSenderBlockedByPatterns('user@name.com', ['me.com'])).toBe(false);
    expect(isSenderBlockedByPatterns('alerts@vip.example.org', ['*.example.org'])).toBe(true);
    expect(isSenderBlockedByPatterns('ceo@spam.io', ['ceo@spam.io'])).toBe(true);
    expect(isSenderBlockedByPatterns('other@spam.io', ['ceo@spam.io'])).toBe(false);

    // 3. autoTranslate default matches between unauthenticated bootstrap and public config
    const env = makeTestEnv({
      AI: {
        run: async (_model: string, input: Record<string, unknown>) => {
          const msgs = (input.messages as Array<{ content: string }>) || [];
          const arr = JSON.parse(msgs[1]?.content || '[]') as string[];
          return { response: JSON.stringify(arr.map((s) => `译:${s}`)) };
        }
      }
    });
    await ensureSeeded(env);
    await env.DB.prepare("DELETE FROM system_settings WHERE key = 'auto_translate'").run();
    const bootCfg = await getBootstrapConfig(env);
    const pubCfg = await getPublicConfig(env);
    expect(bootCfg.autoTranslate).toBe(false);
    expect(pubCfg.autoTranslate).toBe(false);

    // 4. DeepL chunks >40 items and Workers AI chunks >12 items cleanly
    const deepLBatchSizes: number[] = [];
    const many45 = Array.from({ length: 45 }, (_, i) => `Line ${i}`);
    const dlRes = await translateViaDeepL(many45, 'zh-CN', 'key:fx', async (_url, init) => {
      const body = JSON.parse(String(init?.body || '{}')) as { text: string[] };
      deepLBatchSizes.push(body.text.length);
      return Response.json({ translations: body.text.map((t) => ({ text: `ZH:${t}` })) });
    });
    expect(deepLBatchSizes).toEqual([40, 5]);
    expect(dlRes?.get('Line 44')).toBe('ZH:Line 44');

    const aiBatchSizes: number[] = [];
    const many25 = Array.from({ length: 25 }, (_, i) => `Para ${i}`);
    const aiRes = await translateViaWorkersAi(many25, 'zh-CN', {
      run: async (_model, input) => {
        const msgs = (input.messages as Array<{ content: string }>) || [];
        const arr = JSON.parse(msgs[1]?.content || '[]') as string[];
        aiBatchSizes.push(arr.length);
        return { response: JSON.stringify(arr.map((s) => `AI:${s}`)) };
      }
    });
    expect(aiBatchSizes).toEqual([12, 12, 1]);
    expect(aiRes?.get('Para 24')).toBe('AI:Para 24');

    // 5. POST /api/admin/translate/test returns active provider, latency, and translated text + setup-check reports aiBound
    const app = createApp();
    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminToken = login.data.token as string;
    const trTest = await reqJson(app, env, '/api/admin/translate/test', {
      method: 'POST',
      token: adminToken,
      json: { targetLang: 'zh-CN', text: 'Sign in to Claude.' }
    });
    expect(trTest.status).toBe(200);
    expect(trTest.data.provider).toBe('workers-ai');
    expect(trTest.data.translated).toBe('译:Sign in to Claude.');
    expect(typeof trTest.data.latencyMs).toBe('number');

    const checkRes = await reqJson(app, env, '/api/admin/setup-check', { token: adminToken });
    expect(checkRes.status).toBe(200);
    expect(checkRes.data.checks.aiBound).toBe(true);
  });

  it('verifies Resend Svix webhook signatures and supports admin Telegram/Webhook test push', async () => {
    const rawKey = new Uint8Array(24);
    rawKey.fill(7);
    const whsec = `whsec_${btoa(String.fromCharCode(...rawKey))}`;
    const env = makeTestEnv({ RESEND_WEBHOOK_SECRET: whsec });
    await ensureSeeded(env);

    // Track outbound test notifications
    const notifyHits: Array<{ url: string; secret: string | null }> = [];
    const app = createApp({
      notificationFetcher: async (url, init) => {
        const hdrs = new Headers(init?.headers);
        notifyHits.push({ url: String(url), secret: hdrs.get('x-starrymail-webhook-secret') });
        return Response.json({ ok: true });
      }
    });

    // Seed an outbound email linked to a Resend message id
    const nowIso = new Date().toISOString();
    const insertRes = await env.DB.prepare(
      `INSERT INTO emails (user_id, alias_id, alias_address, thread_key, direction, from_address, to_json, subject, status, brevo_message_id, created_at)
       VALUES (1, 1, 'admin@example.com', 't-svix', 'outbound', 'admin@example.com', '["bob@external.test"]', 'Svix Test', 'sent', 're_msg_123', ?)`
    )
      .bind(nowIso)
      .run();
    const emailId = Number(insertRes.meta.last_row_id);
    await env.DB.prepare(
      `INSERT INTO email_provider_messages (email_id, provider, message_id, created_at) VALUES (?, 'resend', 're_msg_123', ?)`
    )
      .bind(emailId, nowIso)
      .run();

    const signSvix = async (id: string, ts: string, body: string) => {
      const key = await crypto.subtle.importKey('raw', rawKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${ts}.${body}`));
      const b64 = btoa(String.fromCharCode(...new Uint8Array(sigBuf)));
      return `v1,${b64}`;
    };

    const payload = JSON.stringify({
      type: 'email.delivered',
      created_at: nowIso,
      data: { email_id: 're_msg_123', to: ['bob@external.test'] }
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const validSig = await signSvix('msg_svix_1', ts, payload);

    // Invalid signature rejected
    const badRes = await app.fetch(
      new Request('http://relay.local/api/webhooks/resend', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'svix-id': 'msg_svix_1',
          'svix-timestamp': ts,
          'svix-signature': 'v1,invalid=='
        },
        body: payload
      }),
      env
    );
    expect(badRes.status).toBe(401);

    // Stale timestamp (>300s) rejected
    const staleTs = String(Math.floor(Date.now() / 1000) - 600);
    const staleSig = await signSvix('msg_svix_2', staleTs, payload);
    const staleRes = await app.fetch(
      new Request('http://relay.local/api/webhooks/resend', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'svix-id': 'msg_svix_2',
          'svix-timestamp': staleTs,
          'svix-signature': staleSig
        },
        body: payload
      }),
      env
    );
    expect(staleRes.status).toBe(401);

    // Valid signature advances email status to delivered
    const okRes = await app.fetch(
      new Request('http://relay.local/api/webhooks/resend', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'svix-id': 'msg_svix_1',
          'svix-timestamp': ts,
          'svix-signature': validSig
        },
        body: payload
      }),
      env
    );
    expect(okRes.status).toBe(200);
    const row = await env.DB.prepare('SELECT status FROM emails WHERE id = ?').bind(emailId).first<{ status: string }>();
    expect(row?.status).toBe('delivered');

    // Admin Telegram & Webhook test endpoints
    const login = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@example.com', password: 'admin123456' }
    });
    const adminToken = login.data.token as string;
    await reqJson(app, env, '/api/admin/config', {
      method: 'PUT',
      token: adminToken,
      json: {
        tgBotToken: '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZ12345',
        tgChatId: '-100123456',
        customWebhookUrl: 'https://hooks.example.org/inbound',
        customWebhookSecret: 'hook-secret-123'
      }
    });
    const tgTest = await reqJson(app, env, '/api/admin/notify/test', {
      method: 'POST',
      token: adminToken,
      json: { channel: 'telegram' }
    });
    expect(tgTest.status).toBe(200);
    const whTest = await reqJson(app, env, '/api/admin/notify/test', {
      method: 'POST',
      token: adminToken,
      json: { channel: 'webhook' }
    });
    expect(whTest.status).toBe(200);
    expect(notifyHits.length).toBe(2);
    expect(notifyHits[0].url).toContain('api.telegram.org/bot123456:');
    expect(notifyHits[1]).toEqual({ url: 'https://hooks.example.org/inbound', secret: 'hook-secret-123' });
  });
});
