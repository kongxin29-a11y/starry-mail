import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, CheckCircle2, Copy, KeyRound, Search, X } from 'lucide-react';
import type { EmailRecord } from '@starry-mail/shared';
import { formatRelativeTime } from '../lib/format.ts';
import { tr, useI18n } from '../lib/i18n.tsx';

function usedOtpsKey(userId?: number): string {
  return userId ? `starrymail.usedOtpIds.${userId}` : 'starrymail.usedOtpIds';
}

function readUsedOtpIds(userId?: number): number[] {
  try {
    const raw = localStorage.getItem(usedOtpsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      : [];
  } catch {
    return [];
  }
}

function writeUsedOtpIds(ids: number[], userId?: number): void {
  try {
    localStorage.setItem(usedOtpsKey(userId), JSON.stringify(ids.slice(-200)));
  } catch {
    // ignore storage errors
  }
}

interface OtpVaultViewProps {
  userId?: number;
  items: EmailRecord[];
  onCopyOtp: (code: string) => void;
  onOpenEmail: (email: EmailRecord) => void;
}

export function OtpVaultView({ userId, items, onCopyOtp, onOpenEmail }: OtpVaultViewProps) {
  const { lang, t } = useI18n();
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [scope, setScope] = useState<'all' | 'today'>('all');
  const [query, setQuery] = useState('');
  const [usedIds, setUsedIds] = useState<number[]>(() => readUsedOtpIds(userId));

  useEffect(() => {
    setUsedIds(readUsedOtpIds(userId));
  }, [userId]);

  const allOtpItems = useMemo(
    () => items.filter((item) => Boolean(item.otpCode) && !item.deletedAt && !item.isSpam),
    [items]
  );

  const todayCount = useMemo(() => {
    const todayStr = new Date().toDateString();
    return allOtpItems.filter((item) => new Date(item.createdAt).toDateString() === todayStr).length;
  }, [allOtpItems]);

  const otpItems = useMemo(() => {
    const todayStr = new Date().toDateString();
    const q = query.trim().toLowerCase();
    return allOtpItems.filter((item) => {
      if (scope === 'today' && new Date(item.createdAt).toDateString() !== todayStr) return false;
      if (!q) return true;
      return (
        (item.otpCode || '').toLowerCase().includes(q) ||
        (item.fromName || '').toLowerCase().includes(q) ||
        (item.fromAddress || '').toLowerCase().includes(q) ||
        (item.aliasAddress || '').toLowerCase().includes(q) ||
        (item.subject || '').toLowerCase().includes(q)
      );
    });
  }, [allOtpItems, scope, query]);

  const usedSet = useMemo(() => new Set(usedIds), [usedIds]);

  function handleCopy(id: number, code: string) {
    onCopyOtp(code);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1300);
  }

  function handleToggleUsed(id: number) {
    const next = usedIds.includes(id) ? usedIds.filter((x) => x !== id) : [...usedIds, id];
    writeUsedOtpIds(next, userId);
    setUsedIds(next);
  }

  if (allOtpItems.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <div className="liquid-pill mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--ink-muted)]">
          <KeyRound className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-semibold text-[var(--ink)]">{t('otpVaultEmptyTitle')}</h2>
        <p className="mt-1 max-w-sm text-xs text-[var(--ink-muted)]">{t('otpVaultEmptyDesc')}</p>
      </div>
    );
  }

  return (
    <div className="thin-scroll flex-1 overflow-y-auto p-3.5 pb-24 lg:pb-5 sm:p-5 space-y-4">
      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-1 rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-1">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`h-7 rounded-full px-3 text-xs transition cursor-pointer ${
              scope === 'all'
                ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-sm'
                : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            {tr(lang, { zh: '全部', 'zh-TW': '全部', en: 'All', ja: 'すべて', ko: '전체', de: 'Alle', fr: 'Tout', es: 'Todo' })} ({allOtpItems.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('today')}
            className={`h-7 rounded-full px-3 text-xs transition cursor-pointer ${
              scope === 'today'
                ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-sm'
                : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            {tr(lang, { zh: '今日', 'zh-TW': '今日', en: 'Today', ja: '今日', ko: '오늘', de: 'Heute', fr: 'Aujourd’hui', es: 'Hoy' })} ({todayCount})
          </button>
        </div>

        <div className="flex h-8 min-w-[200px] max-w-[300px] flex-1 items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--surface-input)] px-3 focus-within:border-[var(--accent)]">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr(lang, { zh: '搜索验证码、发件人或邮箱...', 'zh-TW': '搜尋驗證碼、寄件人或信箱...', en: 'Search code, sender, email...', ja: 'コード、送信者、メールを検索...', ko: '인증코드, 발신자, 이메일 검색...', de: 'Code, Absender, E-Mail suchen...', fr: 'Rechercher code, expéditeur, e-mail...', es: 'Buscar código, remitente o correo...' })}
            className="h-full min-w-0 flex-1 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={tr(lang, { zh: '清空', 'zh-TW': '清空', en: 'Clear', ja: 'クリア', ko: '지우기', de: 'Leeren', fr: 'Effacer', es: 'Limpiar' })}
              className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {otpItems.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-[var(--hairline)] px-6 py-12 text-center text-xs text-[var(--ink-muted)]">
          {tr(lang, { zh: '没有符合条件的验证码记录', 'zh-TW': '沒有符合條件的驗證碼記錄', en: 'No matching verification codes', ja: '一致する認証コードはありません', ko: '일치하는 인증 코드가 없습니다', de: 'Keine passenden Bestätigungscodes', fr: 'Aucun code de vérification trouvé', es: 'Sin códigos de verificación coincidentes' })}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {otpItems.map((item) => {
            const isCopied = copiedId === item.id;
            const isUsed = usedSet.has(item.id);
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => handleCopy(item.id, item.otpCode!)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCopy(item.id, item.otpCode!);
                  }
                }}
                className={`group flex flex-col justify-between rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-strong)] p-4 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.10)] transition hover:-translate-y-0.5 hover:border-[var(--accent-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 cursor-pointer ${
                  isUsed ? 'opacity-60' : ''
                }`}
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

                <div
                  className={`my-4 flex items-center justify-between rounded-2xl border px-4 py-3 ${
                    isUsed
                      ? 'border-[var(--hairline)] bg-[var(--surface-chip)]'
                      : 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                  }`}
                >
                  <span
                    className={`tabular-nums min-w-0 break-all font-mono text-2xl font-bold tracking-widest ${
                      isUsed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--accent)]'
                    }`}
                  >
                    {item.otpCode}
                  </span>
                  <span className="liquid-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)]">
                    {isCopied ? <Check className="h-3.5 w-3.5 text-[var(--emerald)]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{isCopied ? t('copied') : t('copy')}</span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline-soft)] pt-2.5">
                  <span className="min-w-0 flex-1 truncate text-xs text-[var(--ink-secondary)]">{item.subject}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleUsed(item.id);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition cursor-pointer ${
                        isUsed
                          ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                          : 'bg-[var(--surface-chip)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>
                    {isUsed
                      ? tr(lang, { zh: '已使用', 'zh-TW': '已使用', en: 'Used', ja: '使用済み', ko: '사용됨', de: 'Verwendet', fr: 'Utilisé', es: 'Usado' })
                      : tr(lang, { zh: '标为已用', 'zh-TW': '標為已用', en: 'Mark used', ja: '使用済みにする', ko: '사용 표시', de: 'Als genutzt', fr: 'Marquer utilisé', es: 'Marcar usado' })}
                  </span>
                    </button>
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
