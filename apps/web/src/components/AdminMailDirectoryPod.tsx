import { useState } from 'react';
import { ChevronDown, ChevronRight, Layers, Mail, Search, Shield, User, X } from 'lucide-react';
import type { AdminDirectoryAlias, AdminDirectoryUser } from '@starry-mail/shared';
import { useI18n } from '../lib/i18n.tsx';

interface AdminMailDirectoryPodProps {
  directory: AdminDirectoryUser[];
  loading: boolean;
  selectedOwnerId: number | null;
  selectedAliasId: number | null;
  memberOnly: boolean;
  customAliasOnly: boolean;
  onToggleMemberOnly: () => void;
  onToggleCustomAliasOnly: () => void;
  onSelectTarget: (
    owner: { id: number; email: string } | null,
    alias?: { id: number; address: string } | null
  ) => void;
  onCloseMobile?: () => void;
}

export function AdminMailDirectoryPod({
  directory,
  loading,
  selectedOwnerId,
  selectedAliasId,
  memberOnly,
  customAliasOnly,
  onToggleMemberOnly,
  onToggleCustomAliasOnly,
  onSelectTarget,
  onCloseMobile
}: AdminMailDirectoryPodProps) {
  const { t } = useI18n();
  const [filterText, setFilterText] = useState('');
  const [collapsedUserIds, setCollapsedUserIds] = useState<number[]>([]);

  const needle = filterText.trim().toLowerCase();

  const visibleUsers = directory
    .filter((u) => !memberOnly || u.role === 'member')
    .map((u) => {
      const scopedAliases = customAliasOnly ? u.aliases.filter((a) => !a.isPrimary) : u.aliases;
      if (!needle) return { ...u, aliases: scopedAliases };
      const userMatches =
        u.email.toLowerCase().includes(needle) || u.name.toLowerCase().includes(needle);
      const matchedAliases = scopedAliases.filter((a) => a.address.toLowerCase().includes(needle));
      if (!userMatches && matchedAliases.length === 0) return null;
      return {
        ...u,
        aliases: userMatches ? scopedAliases : matchedAliases
      };
    })
    .filter((u): u is AdminDirectoryUser => Boolean(u && (!customAliasOnly || u.aliases.length > 0)));

  const totalVisibleEmails = visibleUsers.reduce(
    (sum, u) => sum + u.aliases.reduce((aSum, a) => aSum + a.totalCount, 0),
    0
  );

  function toggleCollapse(userId: number) {
    setCollapsedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  function renderAliasButton(u: AdminDirectoryUser, al: AdminDirectoryAlias) {
    const active = selectedOwnerId === u.id && selectedAliasId === al.id;
    return (
      <button
        key={al.id}
        type="button"
        onClick={() => onSelectTarget({ id: u.id, email: u.email }, { id: al.id, address: al.address })}
        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
          active
            ? 'bg-[var(--glass-selected)] shadow-[0_6px_18px_-6px_rgba(0,122,255,0.22)]'
            : 'hover:bg-[var(--glass-hover)]'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-1.5">
            <Mail
              className={`mt-0.5 h-3 w-3 shrink-0 ${
                active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
              }`}
            />
            <span
              className={`break-all text-[12px] leading-snug ${
                active ? 'font-semibold text-[var(--ink)]' : 'font-medium text-[var(--ink-secondary)]'
              }`}
              aria-label={al.address}
            >
              {al.address}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1 pl-4.5">
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${
                al.isPrimary
                  ? 'border border-violet-500/35 bg-violet-500/20 text-violet-800 dark:border-violet-400/35 dark:bg-violet-400/18 dark:text-violet-200'
                  : 'border border-teal-500/35 bg-teal-500/20 text-teal-800 dark:border-teal-400/35 dark:bg-teal-400/18 dark:text-teal-200'
              }`}
            >
              {al.isPrimary ? t('primaryMailboxTag') : t('selfCreatedAliasTag')}
            </span>
            <span className="tabular-nums text-[10px] text-[var(--emerald)]">
              {t('inboundShortCount', { count: al.inboundCount })}
            </span>
            <span className="tabular-nums text-[10px] text-[var(--accent)]">
              {t('outboundShortCount', { count: al.outboundCount })}
            </span>
          </div>
        </div>
      </button>
    );
  }

  return (
    <section className="liquid-pod flex h-full w-full flex-col overflow-hidden rounded-[26px] select-none">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">
            {t('auditDirectoryTitle')}
          </h2>
          <span className="tabular-nums rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
            {visibleUsers.length}
          </span>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t('close')}
            className="liquid-pill flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] lg:hidden cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Scope Pills + Filter Search */}
      <div className="space-y-2 px-3.5 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMemberOnly}
            className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition cursor-pointer ${
              memberOnly
                ? 'bg-[var(--accent)] text-white shadow-[0_6px_14px_-4px_rgba(0,122,255,0.45)]'
                : 'liquid-pill text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <User className="h-3 w-3" />
            <span>{t('membersOnlyFilter')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleCustomAliasOnly}
            className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition cursor-pointer ${
              customAliasOnly
                ? 'bg-[var(--accent)] text-white shadow-[0_6px_14px_-4px_rgba(0,122,255,0.45)]'
                : 'liquid-pill text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Mail className="h-3 w-3" />
            <span>{t('customAliasOnlyFilter')}</span>
          </button>
        </div>

        <div className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={t('searchUserOrAliasPlaceholder')}
            className="h-full min-w-0 flex-1 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Directory Tree */}
      <div className="thin-scroll flex-1 overflow-y-auto px-3 pb-3 space-y-1.5">
        <button
          type="button"
          onClick={() => onSelectTarget(null, null)}
          className={`flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left transition cursor-pointer ${
            selectedOwnerId === null && selectedAliasId === null
              ? 'bg-[var(--glass-selected)] shadow-[0_6px_20px_-6px_rgba(0,122,255,0.18)]'
              : 'hover:bg-[var(--glass-hover)]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Layers
              className={`h-4 w-4 ${
                selectedOwnerId === null && selectedAliasId === null
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--ink-muted)]'
              }`}
            />
            <span className="text-[13px] font-semibold text-[var(--ink)]">{t('allAuditMails')}</span>
          </div>
          <span className="tabular-nums rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-muted)]">
            {totalVisibleEmails}
          </span>
        </button>

        <div className="my-1 border-t border-[var(--hairline-soft)]" />

        {loading && directory.length === 0 && (
          <div className="py-8 text-center text-xs text-[var(--ink-muted)]">{t('processing')}</div>
        )}

        {!loading && visibleUsers.length === 0 && (
          <div className="py-8 text-center text-xs text-[var(--ink-muted)]">
            {t('noMatchingDirectoryUsers')}
          </div>
        )}

        {visibleUsers.map((u) => {
          const isUserSelected = selectedOwnerId === u.id && selectedAliasId === null;
          const isCollapsed = collapsedUserIds.includes(u.id) && !needle;

          return (
            <div
              key={u.id}
              className="rounded-2xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)]/70 p-1.5"
            >
              <div
                onClick={() => onSelectTarget({ id: u.id, email: u.email }, null)}
                className={`flex items-center justify-between gap-1.5 rounded-xl px-2 py-2 transition cursor-pointer ${
                  isUserSelected
                    ? 'bg-[var(--glass-selected)] shadow-[0_6px_18px_-6px_rgba(0,122,255,0.20)]'
                    : 'hover:bg-[var(--glass-hover)]'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCollapse(u.id);
                    }}
                    className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${
                          u.role === 'admin'
                            ? 'border border-amber-500/40 bg-amber-500/20 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/18 dark:text-amber-200'
                            : 'border border-sky-500/35 bg-sky-500/20 text-sky-800 dark:border-sky-400/35 dark:bg-sky-400/18 dark:text-sky-200'
                        }`}
                      >
                        {u.role === 'admin' && <Shield className="h-2.5 w-2.5" />}
                        <span>{u.role === 'admin' ? t('adminRoleBadge') : t('memberRoleBadge')}</span>
                      </span>
                      <span className="truncate text-[12.5px] font-semibold text-[var(--ink)]" aria-label={u.email}>
                        {u.email}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--ink-muted)] tabular-nums">
                      <span>{t('aliasCountBadge', { count: u.aliases.length })}</span>
                      <span className="text-[var(--emerald)]">
                        {t('inboundShortCount', { count: u.inboundCount })}
                      </span>
                      <span className="text-[var(--accent)]">
                        {t('outboundShortCount', { count: u.outboundCount })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {!isCollapsed && u.aliases.length > 0 && (
                <div className="mt-1 space-y-0.5 border-t border-[var(--hairline-soft)] pt-1 pl-2">
                  {u.aliases.map((al) => renderAliasButton(u, al))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
