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

export function SenderAvatar({ email, name, avatarUrl, blockExternalImages = false, className }: SenderAvatarProps) {
  const label = name || email || '?';
  const lookupKey = `${email || ''}|${avatarUrl || ''}|${blockExternalImages ? '1' : '0'}`;
  const [resolved, setResolved] = useState<{ key: string; list: string[] }>(() => ({
    key: lookupKey,
    list: avatarUrl && !isAvatarFailedRecently(avatarUrl) ? [avatarUrl] : []
  }));
  const [idxState, setIdxState] = useState<{ key: string; idx: number }>({ key: lookupKey, idx: 0 });

  useEffect(() => {
    let active = true;
    const normalized = (email || '').trim().toLowerCase();
    const list: string[] = [];

    if (avatarUrl) {
      setResolved({ key: lookupKey, list: isAvatarFailedRecently(avatarUrl) ? [] : [avatarUrl] });
      setIdxState({ key: lookupKey, idx: 0 });
      return () => {
        active = false;
      };
    }

    if (blockExternalImages) {
      setResolved({ key: lookupKey, list: [] });
      setIdxState({ key: lookupKey, idx: 0 });
      return () => {
        active = false;
      };
    }

    const domain = normalized.split('@')[1]?.trim();
    const isValidDomain = domain && domain.includes('.');

    if (!isValidDomain) {
      setResolved({ key: lookupKey, list: [] });
      setIdxState({ key: lookupKey, idx: 0 });
      return () => {
        active = false;
      };
    }

    setResolved({ key: lookupKey, list: [] });
    setIdxState({ key: lookupKey, idx: 0 });

    // 1. Numeric QQ email -> Tencent public QQ avatar
    const qqMatch = normalized.match(/^(\d{5,12})@qq\.com$/);
    if (qqMatch) {
      list.push(proxyImg(`https://q1.qlogo.cn/g?b=qq&nk=${qqMatch[1]}&s=100`));
    }

    void sha256Hex(normalized).then((hash) => {
      if (!active) return;
      // 2. Gravatar (SHA-256)
      if (hash) {
        list.push(proxyImg(`https://www.gravatar.com/avatar/${hash}?d=404&s=80`));
      }
      // 3. Domain favicon (for corporate/service emails like @github.com, @google.com, @microsoft.com)
      list.push(proxyImg(`https://icons.duckduckgo.com/ip3/${domain}.ico`));
      setResolved({ key: lookupKey, list: list.filter((u) => !isAvatarFailedRecently(u)) });
      setIdxState({ key: lookupKey, idx: 0 });
    });

    return () => {
      active = false;
    };
  }, [email, avatarUrl, blockExternalImages, lookupKey]);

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
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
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
