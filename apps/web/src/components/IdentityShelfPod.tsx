import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Copy,
  Layers,
  MoreHorizontal,
  PauseCircle,
  PenLine,
  Pin,
  PlayCircle,
  Search,
  Tag,
  Trash2,
  X,
  Zap
} from 'lucide-react';
import type { AliasItem, MailboxFolder } from '@relay-mail/shared';
import { GlassSelect } from './GlassSelect.tsx';
import { useI18n } from '../lib/i18n.tsx';

interface IdentityShelfPodProps {
  domains: string[];
  aliases: AliasItem[];
  totalUnread: number;
  activeFolder: MailboxFolder;
  activeAliasId: number | null;
  onSelectView: (folder: MailboxFolder, aliasId?: number | null) => void;
  onComposeFromAlias: (alias: AliasItem) => void;
  onMintAlias: (payload: { localPart?: string; domain: string; label?: string; turnstileToken?: string }) => Promise<void>;
  onCopyAddress: (address: string) => void;
  onToggleAliasMute: (alias: AliasItem) => void;
  onToggleAliasPin: (alias: AliasItem) => void;
  onUpdateAliasLabel: (alias: AliasItem, label: string) => void;
  onDeleteAlias: (alias: AliasItem) => void;
  onCloseMobile?: () => void;
  canMintAlias?: boolean;
  canDeleteAlias?: boolean;
  canSend?: boolean;
  turnstileSiteKey?: string;
  addVerifyOpen?: boolean;
  isDark?: boolean;
}

export function IdentityShelfPod({
  domains,
  aliases,
  totalUnread,
  activeFolder,
  activeAliasId,
  onSelectView,
  onComposeFromAlias,
  onMintAlias,
  onCopyAddress,
  onToggleAliasMute,
  onToggleAliasPin,
  onUpdateAliasLabel,
  onDeleteAlias,
  onCloseMobile,
  canMintAlias = true,
  canDeleteAlias = true,
  canSend = true,
  turnstileSiteKey = '',
  addVerifyOpen = false,
  isDark = false
}: IdentityShelfPodProps) {
  const { t, lang } = useI18n();

  const formatAliasLabel = (label: string) => {
    const key = label.trim().toLowerCase();
    if (key === 'primary') return lang === 'en' ? 'Primary' : lang === 'ja' ? 'メイン' : lang === 'ko' ? '기본' : lang === 'zh-TW' ? '主信箱' : '主邮箱';
    if (key === 'dev signup') return lang === 'en' ? 'Dev Signup' : lang === 'ja' ? '開発登録' : lang === 'ko' ? '개발 가입' : lang === 'zh-TW' ? '開發註冊' : '开发注册';
    if (key === 'verify') return lang === 'en' ? 'Verify' : lang === 'ja' ? '認証' : lang === 'ko' ? '인증' : lang === 'zh-TW' ? '驗證' : '验证';
    return label;
  };
  const [prefix, setPrefix] = useState('');
  const [selectedDomain, setSelectedDomain] = useState(domains[0] || 'example.com');
  const [minting, setMinting] = useState(false);
  const [aliasFilter, setAliasFilter] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pendingMintPayload, setPendingMintPayload] = useState<{
    localPart?: string;
    domain: string;
    label?: string;
  } | null>(null);
  const addTurnstileRef = useRef<HTMLDivElement | null>(null);
  const addTurnstileWidgetRef = useRef<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [menuState, setMenuState] = useState<{
    alias: AliasItem;
    top: number;
    left: number;
    flipTop: boolean;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuState) return;
    const close = () => setMenuState(null);
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menuState]);

  function openActionMenu(alias: AliasItem, anchorX: number, anchorY: number, anchorBottom: number) {
    const menuWidth = 176;
    const estHeight = alias.isPrimary ? 180 : 220;
    const flipTop = window.innerHeight - anchorBottom < estHeight && anchorY > estHeight;
    const left = Math.max(8, Math.min(anchorX - menuWidth, window.innerWidth - menuWidth - 8));
    setMenuState({
      alias,
      top: flipTop ? anchorY - 6 : anchorBottom + 6,
      left,
      flipTop
    });
  }

  const effectiveDomain = domains.includes(selectedDomain) ? selectedDomain : domains[0] || 'example.com';

  const visibleAliases = aliasFilter.trim()
    ? aliases.filter(
        (a) =>
          a.address.toLowerCase().includes(aliasFilter.trim().toLowerCase()) ||
          a.label.toLowerCase().includes(aliasFilter.trim().toLowerCase())
      )
    : aliases;

  async function submitMintWithOptionalTurnstile(payload: { localPart?: string; domain: string; label?: string }) {
    if (addVerifyOpen && turnstileSiteKey) {
      setPendingMintPayload(payload);
      return;
    }
    setMinting(true);
    try {
      await onMintAlias(payload);
      setPrefix('');
    } catch (err: any) {
      if ((err?.code === 'TURNSTILE_REQUIRED' || String(err?.message || '').includes('Turnstile')) && turnstileSiteKey) {
        setPendingMintPayload(payload);
        return;
      }
      throw err;
    } finally {
      setMinting(false);
    }
  }

  useEffect(() => {
    if (!pendingMintPayload || !turnstileSiteKey) return;
    let cancelled = false;
    const renderWidget = () => {
      const ts = (window as any).turnstile;
      if (cancelled || !ts || !addTurnstileRef.current) return;
      if (addTurnstileWidgetRef.current) {
        try {
          ts.remove(addTurnstileWidgetRef.current);
        } catch {
          // ignore
        }
      }
      addTurnstileWidgetRef.current = ts.render(addTurnstileRef.current, {
        sitekey: turnstileSiteKey,
        theme: isDark ? 'dark' : 'light',
        callback: async (token: string) => {
          const targetPayload = pendingMintPayload;
          if (!targetPayload) return;
          setMinting(true);
          try {
            await onMintAlias({ ...targetPayload, turnstileToken: token });
            setPendingMintPayload(null);
            setPrefix('');
          } catch {
            // error toast handled by parent; allow retry
          } finally {
            setMinting(false);
          }
        }
      });
    };

    if ((window as any).turnstile) {
      renderWidget();
    } else {
      const existingScript = document.getElementById('cf-turnstile-script');
      if (!existingScript) {
        const script = document.createElement('script');
        script.id = 'cf-turnstile-script';
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = renderWidget;
        document.head.appendChild(script);
      } else {
        existingScript.addEventListener('load', renderWidget);
      }
    }

    return () => {
      cancelled = true;
      const ts = (window as any).turnstile;
      if (ts && addTurnstileWidgetRef.current) {
        try {
          ts.remove(addTurnstileWidgetRef.current);
        } catch {
          // ignore
        }
        addTurnstileWidgetRef.current = null;
      }
    };
  }, [pendingMintPayload, turnstileSiteKey, isDark, onMintAlias]);

  async function handleQuickMint(e?: FormEvent) {
    e?.preventDefault();
    if (minting) return;
    await submitMintWithOptionalTurnstile({
      localPart: prefix.trim() || undefined,
      domain: effectiveDomain
    });
  }

  async function handleRandomMint() {
    if (minting) return;
    await submitMintWithOptionalTurnstile({ domain: effectiveDomain });
  }

  return (
    <section className="liquid-pod flex h-full w-full flex-col overflow-hidden rounded-[26px] select-none">
      {/* Dedicated Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-semibold tracking-tight text-[var(--ink)]">{t('identityPool')}</span>
          <span className="tabular-nums rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
            {aliases.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {activeAliasId !== null && (
            <button
              type="button"
              onClick={() => onSelectView('unified', null)}
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {t('resetFilter')}
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              title={t('closeShelf')}
              className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] lg:hidden cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Quick-Mint Capsule */}
      <div className="px-3.5 pb-3">
        {canMintAlias && (
        <form onSubmit={handleQuickMint} className="relative flex items-center gap-1.5">
          <div className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-full border border-[var(--glass-border)] bg-[var(--surface-input)] pl-3 pr-1.5 focus-within:border-[var(--accent)]">
            <input
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder={t('prefixPlaceholder')}
              className="h-full min-w-0 flex-1 bg-transparent py-0 text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
            />
            <GlassSelect
              value={effectiveDomain}
              onChange={(val) => setSelectedDomain(val)}
              variant="chip"
              align="right"
              minMenuWidth={152}
              ariaLabel={t('selectMintDomain')}
              className="max-w-[122px] shrink-0"
              options={domains.map((d) => ({ value: d, label: `@${d}` }))}
            />
          </div>

          <button
            type="button"
            disabled={minting}
            onClick={handleRandomMint}
            title={t('quickRandomMintTitle')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-[0_6px_16px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
          >
            <Zap className="h-4 w-4" />
          </button>
        </form>
        )}

        {aliases.length >= 4 && (
          <div className="mt-2 flex h-8 items-center gap-1.5 rounded-full border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={aliasFilter}
              onChange={(e) => setAliasFilter(e.target.value)}
              placeholder={t('searchAliasPlaceholder')}
              className="h-full min-w-0 flex-1 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
            />
            {aliasFilter && (
              <button
                type="button"
                onClick={() => setAliasFilter('')}
                className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Dedicated Scrollable Identity Stream */}
      <div className="thin-scroll flex-1 overflow-y-auto px-3 pb-3 space-y-1">
        {/* Top "All Aliases" Anchor Row */}
        <button
          type="button"
          onClick={() => onSelectView('unified', null)}
          className={`flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left transition cursor-pointer ${
            activeAliasId === null && activeFolder === 'unified'
              ? 'bg-[var(--glass-selected)] shadow-[0_6px_20px_-6px_rgba(0,122,255,0.18)]'
              : 'hover:bg-[var(--glass-hover)]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Layers
              className={`h-4 w-4 ${
                activeAliasId === null && activeFolder === 'unified' ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
              }`}
            />
            <span className="text-[13px] font-semibold text-[var(--ink)]">{t('viewAllAliasEmails')}</span>
          </div>
          {totalUnread > 0 && (
            <span className="tabular-nums rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
              {totalUnread}
            </span>
          )}
        </button>

        <div className="my-1.5 border-t border-[var(--hairline-soft)]" />

        {visibleAliases.map((alias) => {
          const isSelected = activeAliasId === alias.id && activeFolder === 'unified';
          const isMuted = alias.status === 'muted';
          const isEditing = editingId === alias.id;
          const isMenuOpen = menuState?.alias.id === alias.id;

          return (
            <div
              key={alias.id}
              onClick={() => onSelectView('unified', isSelected ? null : alias.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                openActionMenu(alias, e.clientX + 160, e.clientY, e.clientY);
              }}
              className={`group relative rounded-2xl px-3 py-2.5 transition cursor-pointer ${
                isSelected
                  ? 'bg-[var(--glass-selected)] shadow-[0_6px_20px_-6px_rgba(0,122,255,0.20)]'
                  : isMenuOpen
                  ? 'bg-[var(--glass-hover)]'
                  : 'hover:bg-[var(--glass-hover)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      isMuted
                        ? 'bg-[var(--amber)]'
                        : isSelected
                        ? 'bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]'
                        : 'bg-[var(--ink-muted)] opacity-35'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[13px] ${
                        isSelected ? 'font-semibold text-[var(--ink)]' : 'font-medium text-[var(--ink)]'
                      } ${isMuted ? 'line-through opacity-55' : ''}`}
                      title={alias.address}
                    >
                      {alias.address}
                    </div>
                    {(alias.label || isMuted) && !isEditing && (
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[var(--ink-muted)]">
                        {alias.label && <span>{formatAliasLabel(alias.label)}</span>}
                        {isMuted && <span className="font-semibold text-[var(--amber)]">{t('mutedTag')}</span>}
                      </div>
                    )}
                  </div>
                </div>

                {/* Stationary non-overlapping controls strictly on the far right */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex shrink-0 items-center gap-1"
                >
                  {alias.unreadCount > 0 && (
                    <span className="tabular-nums rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {alias.unreadCount}
                    </span>
                  )}
                  {canSend && (
                    <button
                      type="button"
                      onClick={() => onComposeFromAlias(alias)}
                      title={t('composeWithAlias', { address: alias.address })}
                      aria-label={t('composeWithAlias', { address: alias.address })}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-chip)] text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                    >
                      <PenLine className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      if (isMenuOpen) {
                        setMenuState(null);
                        return;
                      }
                      const rect = e.currentTarget.getBoundingClientRect();
                      openActionMenu(alias, rect.right, rect.top, rect.bottom);
                    }}
                    title={t('moreAliasActions')}
                    aria-label={`${t('moreAliasActions')} ${alias.address}`}
                    className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                      isMenuOpen
                        ? 'bg-[var(--glass-selected)] text-[var(--accent)] shadow-xs'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--surface-chip)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {isEditing && (
                <form
                  onClick={(e) => e.stopPropagation()}
                  onSubmit={(e) => {
                    e.preventDefault();
                    onUpdateAliasLabel(alias, editingLabel);
                    setEditingId(null);
                  }}
                  className="mt-2 flex gap-1"
                >
                  <input
                    type="text"
                    autoFocus
                    value={editingLabel}
                    onChange={(e) => setEditingLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingId(null);
                      }
                    }}
                    placeholder={t('aliasLabelPlaceholder')}
                    className="h-7 min-w-0 flex-1 rounded-lg border border-[var(--accent-border)] bg-[var(--surface-input)] px-2 text-xs text-[var(--ink)] outline-none"
                  />
                  <button
                    type="submit"
                    className="h-7 rounded-lg bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    {t('confirm')}
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      {/* Portal-rendered Floating Glass Context Action Menu (Never covers email text!) */}
      {menuState &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: menuState.top,
              left: menuState.left,
              width: 176,
              transform: menuState.flipTop ? 'translateY(-100%)' : 'none'
            }}
            className="z-[90]"
          >
            <div className="liquid-sheet animate-menu-in rounded-2xl p-1.5 shadow-2xl space-y-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  onCopyAddress(menuState.alias.address);
                  setMenuState(null);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <span>{t('copyEmailAddress')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingId(menuState.alias.id);
                  setEditingLabel(menuState.alias.label || '');
                  setMenuState(null);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <span>{t('editLabel')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleAliasMute(menuState.alias);
                  setMenuState(null);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                {menuState.alias.status === 'muted' ? (
                  <>
                    <PlayCircle className="h-3.5 w-3.5 text-[var(--emerald)]" />
                    <span>{t('resumeInbound')}</span>
                  </>
                ) : (
                  <>
                    <PauseCircle className="h-3.5 w-3.5 text-[var(--amber)]" />
                    <span>{t('muteInbound')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleAliasPin(menuState.alias);
                  setMenuState(null);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <Pin className={`h-3.5 w-3.5 ${menuState.alias.pinnedOrder > 0 ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`} />
                <span>{menuState.alias.pinnedOrder > 0 ? t('unpinIdentity') : t('pinIdentity')}</span>
              </button>

              {!menuState.alias.isPrimary && canDeleteAlias && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAlias(menuState.alias);
                    setMenuState(null);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('deleteAlias')}</span>
                </button>
              )}
            </div>
          </div>,
          document.body
        )}

      {pendingMintPayload &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 backdrop-blur-sm">
            <div className="liquid-pod w-full max-w-sm rounded-[24px] p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--ink)]">{t('completeTurnstileTitle')}</h4>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{t('completeTurnstileDesc')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingMintPayload(null)}
                  className="liquid-pill flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex justify-center py-1">
                <div ref={addTurnstileRef} />
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
