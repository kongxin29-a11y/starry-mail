import { useEffect, useRef, useState } from 'react';
import { Copy, Mail, Moon, PenLine, Search, ShieldCheck, SlidersHorizontal, Sun, Trash2, UserCog, X, Zap } from 'lucide-react';
import type { AliasItem, EmailRecord, MailboxFolder, WorkspaceSection } from '@starry-mail/shared';
import { useFocusTrap } from '../hooks/useFocusTrap.ts';
import { tr, useI18n } from '../lib/i18n.tsx';

interface CommandPaletteProps {
  open: boolean;
  isDark: boolean;
  isAdmin: boolean;
  canMintAlias?: boolean;
  canSend?: boolean;
  aliases: AliasItem[];
  emails: EmailRecord[];
  onClose: () => void;
  onSelectAlias: (aliasId: number) => void;
  onSelectFolder: (folder: MailboxFolder) => void;
  onSelectSection: (section: WorkspaceSection) => void;
  onSelectEmail: (email: EmailRecord) => void;
  onRandomMint: () => void;
  onOpenCompose: () => void;
  onToggleTheme: () => void;
  onCopyText: (val: string) => void;
}

export function CommandPalette({
  open,
  isDark,
  isAdmin,
  canMintAlias = true,
  canSend = true,
  aliases,
  emails,
  onClose,
  onSelectAlias,
  onSelectFolder,
  onSelectSection,
  onSelectEmail,
  onRandomMint,
  onOpenCompose,
  onToggleTheme,
  onCopyText
}: CommandPaletteProps) {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(open, dialogRef);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const matchedAliases = aliases
    .filter((a) => !q || a.address.toLowerCase().includes(q) || a.label.toLowerCase().includes(q))
    .slice(0, 6);

  const matchedEmails = emails
    .filter(
      (m) =>
        !q ||
        m.subject.toLowerCase().includes(q) ||
        m.fromAddress.toLowerCase().includes(q) ||
        (m.otpCode || '').toLowerCase().includes(q)
    )
    .slice(0, 6);

  const selectableRuns = [
    ...matchedAliases.map((alias) => () => { onSelectAlias(alias.id); onClose(); }),
    ...matchedEmails.map((email) => () => { onSelectEmail(email); onClose(); })
  ];
  const clampedActive = selectableRuns.length > 0 ? Math.min(activeIndex, selectableRuns.length - 1) : -1;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-md"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('commandPaletteTitle')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
            return;
          }
          if (selectableRuns.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (prev + 1) % selectableRuns.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) => (prev - 1 + selectableRuns.length) % selectableRuns.length);
          } else if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT' && clampedActive >= 0) {
            e.preventDefault();
            selectableRuns[clampedActive]();
          }
        }}
        className="liquid-sheet flex w-full max-w-[560px] flex-col overflow-hidden rounded-[22px] shadow-2xl"
      >
        <div className="flex h-12 items-center gap-2.5 border-b border-[var(--hairline-soft)] px-4">
          <Search className="h-4 w-4 text-[var(--ink-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={t('palettePlaceholder')}
            className="h-full flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scroll max-h-[400px] overflow-y-auto p-2 space-y-3">
          {/* Quick Commands */}
          <div>
            <div className="px-2.5 pb-1 text-[10.5px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              {t('quickCommands')}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {canMintAlias && (
                <button
                  type="button"
                  onClick={() => {
                    onRandomMint();
                    onClose();
                  }}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                >
                  <Zap className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{t('cmdRandomMint')}</span>
                </button>
              )}
              {canSend && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenCompose();
                    onClose();
                  }}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                >
                  <PenLine className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                  <span>{t('cmdCompose')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onSelectFolder('trash');
                  onClose();
                }}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                <span>{t('cmdViewTrash')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleTheme();
                  onClose();
                }}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                )}
                <span>{t('cmdSwitchTheme', { theme: isDark ? t('themeLightName') : t('themeDarkName') })}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('settings-personal');
                  onClose();
                }}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <UserCog className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                <span>{t('cmdPersonalSettings')}</span>
              </button>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSection('manage-users');
                      onClose();
                    }}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>{t('cmdUserList')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSection('manage-permissions');
                      onClose();
                    }}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>{t('cmdPermissions')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSection('manage-system');
                      onClose();
                    }}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>{t('cmdSystemSettings')}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Matching Aliases */}
          {matchedAliases.length > 0 && (
            <div>
              <div className="px-2.5 pb-1 text-[10.5px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {t('matchingAliases', { count: matchedAliases.length })}
              </div>
              <div className="space-y-0.5">
                {matchedAliases.map((alias, idx) => (
                  <div
                    key={alias.id}
                    role="button"
                    tabIndex={0}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onSelectAlias(alias.id);
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onSelectAlias(alias.id);
                        onClose();
                      }
                    }}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--glass-hover)] cursor-pointer ${
                      clampedActive === idx ? 'bg-[var(--glass-hover)] ring-1 ring-[var(--accent)]/40' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="h-3.5 w-3.5 text-[var(--accent)]" />
                      <span className="font-medium text-[var(--ink)]">{alias.address}</span>
                      {alias.label && (
                        <span className="rounded bg-[var(--surface-chip)] px-1.5 py-0 text-[10px] text-[var(--ink-muted)]">
                          {alias.label}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={t('copy')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyText(alias.address);
                        onClose();
                      }}
                      className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--glass-strong)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Matching Emails */}
          {matchedEmails.length > 0 && (
            <div>
              <div className="px-2.5 pb-1 text-[10.5px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {t('recentEmails')}
              </div>
              <div className="space-y-0.5">
                {matchedEmails.map((email, idx) => {
                  const rowIdx = matchedAliases.length + idx;
                  return (
                  <div
                    key={email.id}
                    role="button"
                    tabIndex={0}
                    onMouseEnter={() => setActiveIndex(rowIdx)}
                    onClick={() => {
                      onSelectEmail(email);
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onSelectEmail(email);
                        onClose();
                      }
                    }}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--glass-hover)] cursor-pointer ${
                      clampedActive === rowIdx ? 'bg-[var(--glass-hover)] ring-1 ring-[var(--accent)]/40' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 truncate">
                      <span className="font-semibold text-[var(--ink)]">{email.subject || t('noSubject')}</span>
                      <span className="ml-2 text-[var(--ink-muted)]">{email.fromAddress}</span>
                    </div>
                    {email.otpCode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopyText(email.otpCode!);
                          onClose();
                        }}
                        className="tabular-nums shrink-0 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)] cursor-pointer"
                      >
                        {email.otpCode}
                      </button>
                    )}
                  </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline-soft)] px-4 py-2 text-[10.5px] text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span><kbd className="rounded bg-[var(--surface-chip)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">C</kbd> {tr(lang, { zh: '写信', 'zh-TW': '寫信', en: 'Compose', ja: '作成', ko: '작성', de: 'Verfassen', fr: 'Écrire', es: 'Redactar' })}</span>
            <span><kbd className="rounded bg-[var(--surface-chip)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">J</kbd>/<kbd className="rounded bg-[var(--surface-chip)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">K</kbd> {tr(lang, { zh: '切换邮件', 'zh-TW': '切換郵件', en: 'Next/Prev', ja: '前後移動', ko: '이전/다음', de: 'Weiter/Zurück', fr: 'Suiv./Préc.', es: 'Sig./Ant.' })}</span>
            <span><kbd className="rounded bg-[var(--surface-chip)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">R</kbd> {tr(lang, { zh: '回复', 'zh-TW': '回覆', en: 'Reply', ja: '返信', ko: '답장', de: 'Antworten', fr: 'Répondre', es: 'Responder' })}</span>
            <span><kbd className="rounded bg-[var(--surface-chip)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">S</kbd> {tr(lang, { zh: '星标', 'zh-TW': '星號', en: 'Star', ja: 'スター', ko: '중요', de: 'Markieren', fr: 'Suivre', es: 'Destacar' })}</span>
          </div>
          <span><kbd className="rounded bg-[var(--surface-chip)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">Esc</kbd> {t('close')}</span>
        </div>
      </div>
    </div>
  );
}
