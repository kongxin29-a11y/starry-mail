import { useState } from 'react';
import { ArrowUpRight, Check, Copy, KeyRound } from 'lucide-react';
import type { EmailRecord } from '@relay-mail/shared';
import { formatRelativeTime } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';

interface OtpVaultViewProps {
  items: EmailRecord[];
  onCopyOtp: (code: string) => void;
  onOpenEmail: (email: EmailRecord) => void;
}

export function OtpVaultView({ items, onCopyOtp, onOpenEmail }: OtpVaultViewProps) {
  const { lang, t } = useI18n();
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const otpItems = items.filter((item) => Boolean(item.otpCode));

  function handleCopy(id: number, code: string) {
    onCopyOtp(code);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1300);
  }

  if (otpItems.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <div className="liquid-pill mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--ink-muted)]">
          <KeyRound className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-semibold text-[var(--ink)]">{t('otpVaultEmptyTitle')}</h2>
        <p className="mt-1 max-w-sm text-xs text-[var(--ink-muted)]">
          {t('otpVaultEmptyDesc')}
        </p>
      </div>
    );
  }

  return (
    <div className="thin-scroll flex-1 overflow-y-auto p-3.5 pb-24 lg:pb-5 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {otpItems.map((item) => {
          const isCopied = copiedId === item.id;
          return (
            <div
              key={item.id}
              onClick={() => handleCopy(item.id, item.otpCode!)}
              className="group flex flex-col justify-between rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-strong)] p-4 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.10)] transition hover:-translate-y-0.5 hover:border-[var(--accent-border)] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[var(--ink)]">
                    {item.fromName || item.fromAddress}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                    → {item.aliasAddress}
                  </div>
                </div>
                <span className="tabular-nums shrink-0 text-[11px] text-[var(--ink-muted)]">
                  {formatRelativeTime(item.createdAt, lang)}
                </span>
              </div>

              <div className="my-4 flex items-center justify-between rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3">
                <span className="tabular-nums font-mono text-2xl font-bold tracking-widest text-[var(--accent)]">
                  {item.otpCode}
                </span>
                <span className="liquid-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)]">
                  {isCopied ? <Check className="h-3.5 w-3.5 text-[var(--emerald)]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{isCopied ? t('copied') : t('copy')}</span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline-soft)] pt-2.5">
                <span className="truncate text-xs text-[var(--ink-secondary)]">{item.subject}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenEmail(item);
                  }}
                  className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <span>{t('originalEmailBtn')}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
