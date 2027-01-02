import { useEffect, useState } from 'react';
import { getInitial } from '../lib/format.ts';

interface SenderAvatarProps {
  email: string;
  name?: string | null;
  avatarUrl?: string | null;
  blockExternalImages?: boolean;
  className?: string;
}

const gravatarCache = new Map<string, string>();
const failedAvatarUrls = new Map<string, number>();
const FAILED_AVATAR_TTL_MS = 60_000;
const WINNER_CACHE_KEY = 'starrymail.avatarWinners';
const WINNER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_WINNER_ENTRIES = 300;

let winnerCache: Map<string, { url: string; exp: number }> | null = null;
let winnerPersistTimer: number | null = null;

export function clearAvatarWinnerCache(): void {
  if (winnerPersistTimer !== null) {
    window.clearTimeout(winnerPersistTimer);
    winnerPersistTimer = null;
  }
  winnerCache?.clear();
  winnerCache = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(WINNER_CACHE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}

function getWinnerCache(): Map<string, { url: string; exp: number }> {
  if (winnerCache) return winnerCache;
  winnerCache = new Map();
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(WINNER_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, { url: string; exp: number }>;
        const now = Date.now();
        for (const [k, v] of Object.entries(parsed)) {
          if (v && typeof v.url === 'string' && typeof v.exp === 'number' && v.exp > now) {
            winnerCache.set(k, v);
          }
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return winnerCache;
}

function getCachedWinner(key: string): string | null {
  const map = getWinnerCache();
  const hit = map.get(key);
  if (!hit) return null;
  if (hit.exp <= Date.now()) {
    map.delete(key);
    return null;
  }
  return hit.url;
}

function setCachedWinner(key: string, url: string): void {
  if (!url.startsWith('/api/proxy/image?')) return;
  const map = getWinnerCache();
  if (map.get(key)?.url === url) return;
  if (map.size >= MAX_WINNER_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, { url, exp: Date.now() + WINNER_TTL_MS });
  if (typeof window !== 'undefined' && winnerPersistTimer === null) {
    winnerPersistTimer = window.setTimeout(() => {
      winnerPersistTimer = null;
      try {
        window.localStorage.setItem(WINNER_CACHE_KEY, JSON.stringify(Object.fromEntries(map.entries())));
      } catch {
        // ignore quota errors
      }
    }, 300);
  }
}

function isAvatarFailedRecently(url: string): boolean {
  const exp = failedAvatarUrls.get(url);
  if (exp === undefined) return false;
  if (exp <= Date.now()) {
    failedAvatarUrls.delete(url);
    return false;
  }
  return true;
}

function markAvatarFailed(url: string): void {
  const now = Date.now();
  if (failedAvatarUrls.size > 500) {
    for (const [k, exp] of failedAvatarUrls.entries()) {
      if (exp <= now) failedAvatarUrls.delete(k);
    }
    while (failedAvatarUrls.size > 500) {
      const oldest = failedAvatarUrls.keys().next().value;
      if (!oldest) break;
      failedAvatarUrls.delete(oldest);
    }
  }
  failedAvatarUrls.set(url, now + FAILED_AVATAR_TTL_MS);
}

async function sha256Hex(input: string): Promise<string | null> {
  const normalized = input.trim().toLowerCase();
  const cached = gravatarCache.get(normalized);
  if (cached) return cached;
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
    const hex = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    if (gravatarCache.size > 500) {
      const oldest = gravatarCache.keys().next().value;
      if (oldest) gravatarCache.delete(oldest);
    }
    gravatarCache.set(normalized, hex);
    return hex;
  } catch {
    return null;
  }
}

function proxyImg(url: string): string {
  return `/api/proxy/image?url=${encodeURIComponent(url)}`;
}

const MAIL_SUBDOMAIN_RE =
  /^(?:mail|email|e-?mail|news|newsletter|noreply|no-reply|notify|notifications?|alerts?|bounce|em|e|send|sender|smtp|mg|mkt|marketing|updates?|mailer|post|reply|replies)\./i;

const AUTOMATED_LOCAL_RE =
  /^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|bounce[sd]?|notifications?|alerts?|updates?|newsletter|news|billing|receipts?|security|verify|verification|auto|automated|system|postmaster|daemon|info|support|team|hello|contact)(?:[-_+.].*)?$/i;

function getFaviconDomain(domain: string): string {
  const stripped = domain.replace(MAIL_SUBDOMAIN_RE, '').trim();
  return stripped.includes('.') ? stripped : domain;
}

function isAutomatedSender(localPart: string, domain: string): boolean {
  if (AUTOMATED_LOCAL_RE.test(localPart)) return true;
  if (MAIL_SUBDOMAIN_RE.test(domain)) return true;
  // Long opaque/tokenized sender addresses (e.g. "kvz4hdiwj08pn9gxj52xa") never have Gravatar profiles
  if (localPart.length >= 20 && /[0-9]/.test(localPart) && /[-_+]/.test(localPart)) return true;
  return false;
}

function buildSyncCandidates(email: string, avatarUrl?: string | null, blockExternalImages?: boolean): {
  list: string[];
  winnerKey: string | null;
  needsGravatarLookup: boolean;
  domain: string;
} {
  if (avatarUrl) {
    return {
      list: isAvatarFailedRecently(avatarUrl) ? [] : [avatarUrl],
      winnerKey: null,
      needsGravatarLookup: false,
      domain: ''
    };
  }
  if (blockExternalImages) {
    return { list: [], winnerKey: null, needsGravatarLookup: false, domain: '' };
  }
  const normalized = (email || '').trim().toLowerCase();
  const atIdx = normalized.indexOf('@');
  if (atIdx <= 0) {
    return { list: [], winnerKey: null, needsGravatarLookup: false, domain: '' };
  }
  const localPart = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1).trim();
  if (!domain || !domain.includes('.')) {
    return { list: [], winnerKey: null, needsGravatarLookup: false, domain: '' };
  }

  const faviconDomain = getFaviconDomain(domain);

  const cachedByEmail = getCachedWinner(`e:${normalized}`);
  const faviconUrl = proxyImg(`https://icons.duckduckgo.com/ip3/${faviconDomain}.ico`);
  const list: string[] = [];

    // 0. Check cached personal avatar winner first for instant 0ms frame-0 paint
  if (cachedByEmail && !cachedByEmail.includes('icons.duckduckgo.com') && !isAvatarFailedRecently(cachedByEmail)) {
    list.push(cachedByEmail);
  }

  // 1. Numeric QQ email -> Tencent public QQ avatar (instant sync URL)
  const qqMatch = normalized.match(/^(\d{5,12})@qq\.com$/);
  if (qqMatch) {
    const qqUrl = proxyImg(`https://q1.qlogo.cn/g?b=qq&nk=${qqMatch[1]}&s=100`);
    if (!list.includes(qqUrl)) list.push(qqUrl);
    if (!list.includes(faviconUrl)) list.push(faviconUrl);
    return {
      list: list.filter((u) => !isAvatarFailedRecently(u)),
      winnerKey: `e:${normalized}`,
      needsGravatarLookup: false,
      domain: faviconDomain
    };
  }

  const automated = isAutomatedSender(localPart, domain);
  const cachedByDomain = getCachedWinner(`d:${faviconDomain}`);
  if (automated) {
    // Skip SHA-256 and Gravatar 404 completely for automated/service senders -> instant domain icon!
    if (cachedByDomain && !list.includes(cachedByDomain) && !isAvatarFailedRecently(cachedByDomain)) {
      list.push(cachedByDomain);
    }
    if (!list.includes(faviconUrl)) list.push(faviconUrl);
    return {
      list: list.filter((u) => !isAvatarFailedRecently(u)),
      winnerKey: `d:${faviconDomain}`,
      needsGravatarLookup: false,
      domain: faviconDomain
    };
  }

  // Personal/human sender: show cached winner immediately if available, and fall back to favicon without blocking on SHA-256
  if (cachedByDomain && !list.includes(cachedByDomain) && !isAvatarFailedRecently(cachedByDomain)) {
    list.push(cachedByDomain);
  }
  if (!list.includes(faviconUrl)) list.push(faviconUrl);

  return {
    list: list.filter((u) => !isAvatarFailedRecently(u)),
    winnerKey: `e:${normalized}`,
    needsGravatarLookup: true,
    domain: faviconDomain
  };
}

export function SenderAvatar({ email, name, avatarUrl, blockExternalImages = false, className }: SenderAvatarProps) {
  const label = name || email || '?';
  const normalized = (email || '').trim().toLowerCase();
  const lookupKey = `${normalized}|${avatarUrl || ''}|${blockExternalImages ? '1' : '0'}`;

  const [resolved, setResolved] = useState<{ key: string; list: string[]; winnerKey: string | null }>(() => {
    const sync = buildSyncCandidates(normalized, avatarUrl, blockExternalImages);
    return { key: lookupKey, list: sync.list, winnerKey: sync.winnerKey };
  });
  const [idxState, setIdxState] = useState<{ key: string; idx: number }>({ key: lookupKey, idx: 0 });

  useEffect(() => {
    let active = true;
    const sync = buildSyncCandidates(normalized, avatarUrl, blockExternalImages);
    setResolved({ key: lookupKey, list: sync.list, winnerKey: sync.winnerKey });
    setIdxState({ key: lookupKey, idx: 0 });

    if (!sync.needsGravatarLookup || !normalized) {
      return () => {
        active = false;
      };
    }

    // Check personal Gravatar asynchronously only if we don't already have a real personal winner cached
    const cachedPersonal = getCachedWinner(`e:${normalized}`);
    if (cachedPersonal && !cachedPersonal.includes('icons.duckduckgo.com')) {
      return () => {
        active = false;
      };
    }

    void sha256Hex(normalized).then((hash) => {
      if (!active || !hash) return;
      const gravUrl = proxyImg(`https://www.gravatar.com/avatar/${hash}?d=404&s=80`);
      if (isAvatarFailedRecently(gravUrl)) return;
      // Probe off-DOM so the already-visible domain icon never flickers on Gravatar 404
      const probe = new Image();
      probe.referrerPolicy = 'no-referrer';
      probe.onload = () => {
        if (!active) return;
        setCachedWinner(`e:${normalized}`, gravUrl);
        setResolved({ key: lookupKey, list: [gravUrl, ...sync.list.filter((u) => u !== gravUrl)], winnerKey: `e:${normalized}` });
        setIdxState({ key: lookupKey, idx: 0 });
      };
      probe.onerror = () => {
        markAvatarFailed(gravUrl);
      };
      probe.src = gravUrl;
    });

    return () => {
      active = false;
    };
  }, [normalized, avatarUrl, blockExternalImages, lookupKey]);

  const candidates = resolved.key === lookupKey ? resolved.list : [];
  const idx = idxState.key === lookupKey ? idxState.idx : 0;
  const currentSrc = idx < candidates.length ? candidates[idx] : null;
  const baseClass =
    className ||
    'flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-strong)] text-sm font-bold text-[var(--ink)]';

  if (currentSrc) {
    return (
      <div className={baseClass}>
        <img
          src={currentSrc}
          alt={label}
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onLoad={() => {
            if (!resolved.winnerKey || !currentSrc.startsWith('/api/proxy/image?')) return;
            // Only cache true personal avatars (QQ / Gravatar) under e:<email>; store domain favicons under d:<domain>
            // so setting a Gravatar later is never masked by a cached generic provider icon (e.g. Gmail's "G").
            if (currentSrc.includes('icons.duckduckgo.com')) {
              const domain = getFaviconDomain(normalized.split('@')[1] || '');
              if (domain) setCachedWinner(`d:${domain}`, currentSrc);
              return;
            }
            setCachedWinner(resolved.winnerKey, currentSrc);
          }}
          onError={() => {
            if (currentSrc) {
              markAvatarFailed(currentSrc);
            }
            setIdxState((prev) => ({ key: lookupKey, idx: (prev.key === lookupKey ? prev.idx : 0) + 1 }));
          }}
        />
      </div>
    );
  }

  return <div className={baseClass}>{getInitial(label)}</div>;
}
