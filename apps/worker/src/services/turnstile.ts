import type { VerifyPolicyMode } from '@starry-mail/shared';
import { getSettingsKekCandidates, HttpError, type Env } from '../env.ts';
import { decryptSettingValue, ENCRYPTED_SETTING_PREFIX } from '../lib/crypto.ts';
import { getSettingsMap } from './settings-repo.ts';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export type VerifyScene = 'reg' | 'login' | 'add';

const SCENE_KEYS: Record<VerifyScene, { modeKey: string; countKey: string; dbType: VerifyScene }> = {
  reg: { modeKey: 'register_verify', countKey: 'register_verify_count', dbType: 'reg' },
  login: { modeKey: 'login_verify', countKey: 'login_verify_count', dbType: 'login' },
  add: { modeKey: 'add_verify', countKey: 'add_verify_count', dbType: 'add' }
};

function parseMode(settings: Record<string, string>, modeKey: string): VerifyPolicyMode {
  const raw = settings[modeKey];
  if (raw === 'open' || raw === 'close' || raw === 'rule') return raw;
  // Legacy fallback if turnstile_enabled=true was migrated before 3-mode rollout
  if (settings.turnstile_enabled === 'true') return 'open';
  return 'close';
}

function parseCountLimit(settings: Record<string, string>, countKey: string): number {
  const parsed = Number.parseInt(settings[countKey] ?? '1', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 1;
}

export function extractClientIp(headers: Headers): string {
  const cfIp = headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  // Do not trust client-spoofable leftmost x-forwarded-for behind Cloudflare
  const realIp = headers.get('x-real-ip')?.trim();
  return realIp || '127.0.0.1';
}

export async function getVerifyRecordCount(db: D1Database, ip: string, type: VerifyScene): Promise<number> {
  const row = await db
    .prepare(`SELECT count FROM verify_records WHERE ip = ? AND type = ? LIMIT 1`)
    .bind(ip, type)
    .first<{ count: number }>();
  return Number(row?.count ?? 0);
}

async function verifyTurnstileToken(
  secret: string,
  token: string | undefined,
  remoteIp: string | undefined,
  fetcher: typeof fetch
): Promise<void> {
  if (!secret) {
    throw new HttpError(400, 'Turnstile 已启用但未配置 Secret Key', 'TURNSTILE_MISCONFIGURED');
  }
  if (!token) {
    throw new HttpError(400, '请完成 Turnstile 人机验证', 'TURNSTILE_REQUIRED');
  }

  const body = new URLSearchParams({
    secret,
    response: token
  });
  if (remoteIp) {
    body.set('remoteip', remoteIp);
  }

  const res = await fetcher(TURNSTILE_VERIFY_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(8_000)
  });
  if (!res.ok) {
    throw new HttpError(502, 'Turnstile 校验请求失败', 'TURNSTILE_UPSTREAM_ERROR');
  }
  const data = (await res.json()) as { success?: boolean };
  if (!data.success) {
    throw new HttpError(400, 'Turnstile 验证未通过，请重试', 'TURNSTILE_FAILED');
  }
}

/**
 * Enforces the configured Turnstile policy ('open' | 'close' | 'rule') for reg/login/add.
 * For 'login' in 'rule' mode, increments verify_records up to limit before requiring Turnstile.
 */
export async function enforceTurnstilePolicy(
  dbOrEnv: D1Database | Env,
  scene: VerifyScene,
  token: string | undefined,
  remoteIp: string | undefined,
  fetcher: typeof fetch = fetch,
  preloadedSettings?: Record<string, string>
): Promise<void> {
  const db = 'DB' in dbOrEnv ? dbOrEnv.DB : dbOrEnv;
  const kekCandidates = 'DB' in dbOrEnv ? getSettingsKekCandidates(dbOrEnv) : [];
  const { modeKey, countKey, dbType } = SCENE_KEYS[scene];
  let settings = preloadedSettings;
  if (!settings) {
    const { results } = await db
      .prepare(
        `SELECT key, value FROM system_settings WHERE key IN (?, ?, 'turnstile_enabled', 'turnstile_secret_key')`
      )
      .bind(modeKey, countKey)
      .all<{ key: string; value: string }>();
    settings = {};
    for (const row of results) {
      if (row.key === 'turnstile_secret_key' && kekCandidates.length > 0) {
        settings[row.key] = await decryptSettingValue(row.value, kekCandidates, row.key);
      } else {
        settings[row.key] = row.value;
      }
    }
  }
  const mode = parseMode(settings, modeKey);
  if (mode === 'close') return;

  const ip = remoteIp?.trim() || '127.0.0.1';
  const rawSecret = settings.turnstile_secret_key ?? '';
  const secret =
    kekCandidates.length > 0 && rawSecret.startsWith(ENCRYPTED_SETTING_PREFIX)
      ? await decryptSettingValue(rawSecret, kekCandidates, 'turnstile_secret_key')
      : rawSecret;

  if (mode === 'open') {
    await verifyTurnstileToken(secret, token, ip, fetcher);
    return;
  }

  // mode === 'rule'
  const limit = parseCountLimit(settings, countKey);
  if (scene === 'login') {
    if (limit <= 0) {
      await verifyTurnstileToken(secret, token, ip, fetcher);
      return;
    }
    const now = new Date().toISOString();
    await db
      .prepare(`INSERT OR IGNORE INTO verify_records (ip, type, count, updated_at) VALUES (?, ?, 0, ?)`)
      .bind(ip, dbType, now)
      .run();
    const claim = await db
      .prepare(`UPDATE verify_records SET count = count + 1, updated_at = ? WHERE ip = ? AND type = ? AND count < ?`)
      .bind(now, ip, dbType, limit)
      .run();
    if (Number(claim.meta.changes || 0) === 1) {
      return;
    }
    await verifyTurnstileToken(secret, token, ip, fetcher);
    return;
  }

  // For 'reg' and 'add', limit is checked now; caller increments after action succeeds via recordVerifyAttemptIfRule
  const current = await getVerifyRecordCount(db, ip, dbType);
  if (current >= limit) {
    await verifyTurnstileToken(secret, token, ip, fetcher);
  }
}

async function incrementVerifyRecord(db: D1Database, ip: string, type: VerifyScene): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO verify_records (ip, type, count, updated_at) VALUES (?, ?, 1, ?)
       ON CONFLICT(ip, type) DO UPDATE SET count = verify_records.count + 1, updated_at = excluded.updated_at`
    )
    .bind(ip, type, now)
    .run();
}

export async function recordVerifyAttemptIfRule(
  dbOrEnv: D1Database | Env,
  scene: 'reg' | 'add',
  remoteIp: string | undefined,
  preloadedSettings?: Record<string, string>
): Promise<void> {
  const db = 'DB' in dbOrEnv ? dbOrEnv.DB : dbOrEnv;
  const settings = preloadedSettings || (await getSettingsMap(dbOrEnv));
  const { modeKey, dbType } = SCENE_KEYS[scene];
  if (parseMode(settings, modeKey) !== 'rule') return;
  const ip = remoteIp?.trim() || '127.0.0.1';
  await incrementVerifyRecord(db, ip, dbType);
}

export async function clearVerifyRecords(db: D1Database): Promise<void> {
  await db.prepare(`DELETE FROM verify_records`).run();
}

const ipRateBuckets = new Map<string, { count: number; resetAt: number }>();
const accountRateBuckets = new Map<string, { count: number; resetAt: number }>();

export function resetRateLimitBucketsForTests(): void {
  ipRateBuckets.clear();
  accountRateBuckets.clear();
}

/**
 * Enforces Cloudflare distributed Rate Limiting Binding when mounted on `env`,
 * backed by a local per-isolate window check for sub-minute/multi-minute thresholds and unit tests.
 */
export async function enforceRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  limiter?: RateLimit
): Promise<void> {
  if (limiter && typeof limiter.limit === 'function') {
    const outcome = await limiter.limit({ key });
    if (!outcome.success) {
      throw new HttpError(429, '请求过于频繁，请稍后再试', 'RATE_LIMITED');
    }
  }
  const buckets = key.includes('_email:') ? accountRateBuckets : ipRateBuckets;
  const now = Date.now();
  if (buckets.size > 1000) {
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt <= now) buckets.delete(k);
    }
    // Evict oldest entries instead of clearing all buckets (keeps active attackers throttled)
    while (buckets.size > 5000) {
      const oldestKey = buckets.keys().next().value;
      if (!oldestKey) break;
      buckets.delete(oldestKey);
    }
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (bucket.count >= maxRequests) {
    throw new HttpError(429, '请求过于频繁，请稍后再试', 'RATE_LIMITED');
  }
  bucket.count += 1;
}
