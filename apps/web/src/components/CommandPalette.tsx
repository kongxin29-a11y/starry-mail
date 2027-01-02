import { useEffect, useState } from 'react';
import { Copy, Mail, Moon, PenLine, Search, ShieldCheck, SlidersHorizontal, Sun, Trash2, UserCog, X, Zap } from 'lucide-react';
import type { AliasItem, EmailRecord, MailboxFolder, WorkspaceSection } from '@starry-mail/shared';
import { useI18n } from '../lib/i18n.tsx';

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
  const { t } = useI18n();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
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

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/25 px-4 pt-[12vh] backdrop-blur-md"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('commandPaletteTitle')}
        onClick={(e) => e.stopPropagation()}
        className="liquid-sheet flex w-full max-w-[560px] flex-col overflow-hidden rounded-[22px] shadow-2xl"
      >
        <div className="flex h-12 items-center gap-2.5 border-b border-[var(--hairline-soft)] px-4">
          <Search className="h-4 w-4 text-[var(--ink-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('palettePlaceholder')}
            className="h-full flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
          />
          <button
            type="button"
            onClick={onClose}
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
                {matchedAliases.map((alias) => (
                  <div
                    key={alias.id}
                    onClick={() => {
                      onSelectAlias(alias.id);
                      onClose();
                    }}
                    className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--glass-hover)] cursor-pointer"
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
                {matchedEmails.map((email) => (
                  <div
                    key={email.id}
                    onClick={() => {
                      onSelectEmail(email);
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--glass-hover)] cursor-pointer"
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
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
