import { useEffect, useState } from 'react';
import {
  BarChart3,
  FileEdit,
  Globe,
  Inbox,
  KeyRound,
  Moon,
  PenLine,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Sun,
  Ticket,
  Trash2,
  Users,
  X
} from 'lucide-react';
import type { MailboxFolder, UserSummary, WorkspaceSection } from '@relay-mail/shared';
import type { FolderCounts } from '../lib/api.ts';
import { getInitial } from '../lib/format.ts';
import { INTL_LOCALES, useI18n, type AppLang } from '../lib/i18n.tsx';
import { BrandLogo } from './BrandLogo.tsx';

interface NavigationPodProps {
  siteName: string;
  user: UserSummary;
  counts: FolderCounts;
  activeSection: WorkspaceSection;
  activeFolder: MailboxFolder;
  activeAliasId: number | null;
  isDark: boolean;
  onSelectView: (folder: MailboxFolder, aliasId?: number | null) => void;
  onSelectSection: (section: WorkspaceSection) => void;
  onOpenCompose: () => void;
  onToggleTheme: () => void;
  onLogout: () => void;
  onCloseMobile?: () => void;
  canSend?: boolean;
}

export function NavigationPod({
  siteName,
  user,
  counts,
  activeSection,
  activeFolder,
  activeAliasId,
  isDark,
  onSelectView,
  onSelectSection,
  onOpenCompose,
  onToggleTheme,
  onLogout,
  onCloseMobile,
  canSend = true
}: NavigationPodProps) {
  const { lang, t } = useI18n();
  const [now, setNow] = useState(() => new Date());
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const clockDisplay = formatSidebarDateTime(now, lang);
  const folderNav: Array<{ key: MailboxFolder; label: string; icon: typeof Inbox; badge?: number }> = [
    { key: 'unified', label: t('inbox'), icon: Inbox, badge: counts.unifiedUnread },
    { key: 'otp', label: t('otpVault'), icon: KeyRound, badge: counts.otpCount },
    { key: 'sent', label: t('sent'), icon: Send },
    { key: 'drafts', label: t('drafts'), icon: FileEdit, badge: counts.draftCount },
    { key: 'starred', label: t('starred'), icon: Star, badge: counts.starredCount },
    { key: 'spam', label: t('spamFolder'), icon: ShieldAlert, badge: counts.spamCount },
    { key: 'trash', label: t('trash'), icon: Trash2, badge: counts.trashCount }
  ];

  const manageNav: Array<
    | { kind: 'section'; key: Exclude<WorkspaceSection, 'mail'>; label: string; icon: typeof Settings }
    | { kind: 'folder'; key: MailboxFolder; label: string; icon: typeof Globe }
  > = [
    { kind: 'section', key: 'manage-analysis', label: t('analysisPage'), icon: BarChart3 },
    { kind: 'section', key: 'manage-users', label: t('userList'), icon: Users },
    { kind: 'section', key: 'manage-all-emails', label: t('allEmails'), icon: Globe },
    { kind: 'section', key: 'manage-permissions', label: t('roleControl'), icon: ShieldCheck },
    { kind: 'section', key: 'manage-regkey', label: t('regKeys'), icon: Ticket },
    { kind: 'section', key: 'manage-system', label: t('systemSettings'), icon: SlidersHorizontal }
  ];

  return (
    <aside className="liquid-pod flex h-full w-full flex-col overflow-hidden rounded-[26px] select-none">
      {/* Brand + Language & Theme Pills */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <button
          type="button"
          onClick={() => onSelectView('unified', null)}
          className="flex min-w-0 items-center gap-2.5 rounded-xl py-0.5 text-left transition hover:opacity-80 cursor-pointer"
        >
          <BrandLogo size={34} className="shrink-0 drop-shadow-[0_6px_14px_rgba(10,132,255,0.34)]" />
          <span className="truncate text-[14.5px] font-semibold tracking-tight text-[var(--ink)]">{siteName}</span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? t('switchThemeLight') : t('switchThemeDark')}
            className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              title={t('closeSidebar')}
              className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] lg:hidden cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Primary Compose Action */}
      {canSend && (
        <div className="px-3.5 pb-3">
          <button
            type="button"
            onClick={onOpenCompose}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(0,122,255,0.52)] transition hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>{t('composeEmail')}</span>
          </button>
        </div>
      )}

      {/* Unfolded Navigation Matching cloud-mail Hierarchy */}
      <div className="thin-scroll flex-1 overflow-y-auto px-3 pb-3">
        <div className="mb-1.5 px-2.5 text-[10.5px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
          {t('mailboxGroup')}
        </div>
        <nav className="space-y-0.5">
          {folderNav.map((item) => {
            const IconComp = item.icon;
            const active =
              activeSection === 'mail' &&
              activeFolder === item.key &&
              (item.key !== 'unified' || activeAliasId === null);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectView(item.key, null)}
                className={`flex h-8 w-full items-center justify-between rounded-xl px-2.5 text-[13px] transition cursor-pointer ${
                  active
                    ? 'bg-[var(--glass-selected)] font-semibold text-[var(--ink)] shadow-[0_4px_14px_-4px_rgba(15,23,42,0.10)]'
                    : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <IconComp
                    className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      active ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onSelectSection('settings-personal')}
            className={`flex h-8 w-full items-center gap-2.5 rounded-xl px-2.5 text-[13px] transition cursor-pointer ${
              activeSection === 'settings-personal'
                ? 'bg-[var(--glass-selected)] font-semibold text-[var(--ink)] shadow-[0_4px_14px_-4px_rgba(15,23,42,0.10)]'
                : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
            }`}
          >
            <Settings
              className={`h-4 w-4 shrink-0 ${
                activeSection === 'settings-personal' ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
              }`}
            />
            <span className="truncate">{t('personalSettings')}</span>
          </button>
        </nav>

        {(user.role === 'admin' || user.effectiveRole?.permissions.includes('admin:console')) && (
          <div className="mt-4 border-t border-[var(--hairline-soft)] pt-3">
            <div className="mb-1.5 px-2.5 text-[10.5px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              {t('manageGroup')}
            </div>
            <nav className="space-y-0.5">
              {manageNav.map((item) => {
                const IconComp = item.icon;
                const active =
                  item.kind === 'section'
                    ? activeSection === item.key
                    : activeSection === 'mail' && activeFolder === item.key;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      item.kind === 'section' ? onSelectSection(item.key) : onSelectView(item.key, null)
                    }
                    className={`flex h-8 w-full items-center gap-2.5 rounded-xl px-2.5 text-[13px] transition cursor-pointer ${
                      active
                        ? 'bg-[var(--glass-selected)] font-semibold text-[var(--ink)] shadow-[0_4px_14px_-4px_rgba(15,23,42,0.10)]'
                        : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <IconComp
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* 三排放大版实时日期、农历与秒级时间显示（与侧栏其他组件统一的无背景排版） */}
        <div
          data-testid="sidebar-clock"
          className="mt-4 border-t border-[var(--hairline-soft)] px-2.5 pt-3.5"
        >
          <div className="text-[13px] font-medium text-[var(--ink-secondary)]">
            {clockDisplay.gregorianLine}
          </div>
          {clockDisplay.lunarLine && (
            <div className="mt-0.5 text-[12.5px] font-medium text-[var(--ink-muted)]">
              {clockDisplay.lunarLine}
            </div>
          )}
          <div className="mt-1.5 font-mono text-[20px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--ink)]">
            {clockDisplay.timeLine}
          </div>
        </div>
      </div>

      {/* Bottom Profile Badge + Popover */}
      <div className="relative border-t border-[var(--hairline-soft)] px-3.5 py-3">
        {profileMenuOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setProfileMenuOpen(false)} />
            <div className="liquid-sheet absolute bottom-full left-3 right-3 z-40 mb-2 rounded-2xl p-4 shadow-2xl space-y-3">
              <div className="flex flex-col items-center text-center space-y-1.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ink)] text-sm font-bold text-[var(--canvas)]">
                  {getInitial(user.name || user.email)}
                </span>
                <div className="text-sm font-semibold text-[var(--ink)] truncate max-w-full">
                  {user.name || user.email}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] truncate max-w-full">{user.email}</div>
                <span className="inline-flex rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                  {user.roleGroupName || (user.role === 'admin' ? '超级管理员' : '标准成员')}
                </span>
              </div>

              <div className="space-y-1.5 border-t border-[var(--hairline-soft)] pt-2.5 text-[11.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ink-muted)]">{t('sendLimitModeLabel')}</span>
                  <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent)]">
                    {user.effectiveRole?.sendMode === 'ban'
                      ? t('sendModeLimitBan')
                      : user.effectiveRole?.sendMode === 'internal'
                        ? t('sendModeLimitInternal')
                        : user.effectiveRole?.sendMode === 'day'
                          ? `${user.effectiveRole.sendLimit} / ${t('sendModeLimitDay')}`
                          : user.effectiveRole?.sendMode === 'count'
                            ? `${user.effectiveRole.sendLimit}`
                            : t('unlimited')}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ink-muted)]">{t('maxAliasesLabel')}</span>
                  <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent)]">
                    {user.effectiveRole?.maxAliases && user.effectiveRole.maxAliases > 0
                      ? `${user.effectiveRole.maxAliases}`
                      : t('unlimited')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onLogout();
                }}
                className="w-full rounded-xl bg-[var(--accent)] py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 cursor-pointer"
              >
                {t('signOut')}
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen((v) => !v)}
          className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition hover:bg-[var(--glass-hover)] cursor-pointer"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-xs font-bold text-[var(--canvas)]">
            {getInitial(user.name || user.email)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-[var(--ink)]">{user.name || user.email}</span>
              {user.roleGroupName && (
                <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-1.5 text-[9.5px] font-semibold text-[var(--accent)]">
                  {user.roleGroupName}
                </span>
              )}
            </div>
            <div className="truncate text-[10.5px] text-[var(--ink-muted)]">{user.email}</div>
          </div>
        </button>
      </div>
    </aside>
  );
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function getChineseLunarMonthDay(date: Date, lang: AppLang): string {
  try {
    if (lang === 'zh' || lang === 'zh-TW') {
      const formatted = new Intl.DateTimeFormat(lang === 'zh-TW' ? 'zh-TW-u-ca-chinese' : 'zh-CN-u-ca-chinese', {
        dateStyle: 'long'
      }).format(date);
      const match = formatted.match(/年(.+)$/);
      const monthDay = match?.[1] || formatted;
      return lang === 'zh-TW' ? `農曆${monthDay}` : `农历${monthDay}`;
    }

    const parts = new Intl.DateTimeFormat('en-US-u-ca-chinese', {
      month: 'numeric',
      day: 'numeric'
    }).formatToParts(date);
    const rawMonth = parts.find((p) => p.type === 'month')?.value || '';
    const rawDay = parts.find((p) => p.type === 'day')?.value || '';
    const monthNum = Number.parseInt(rawMonth, 10);
    const dayNum = Number.parseInt(rawDay, 10);
    if (!Number.isFinite(monthNum) || !Number.isFinite(dayNum)) return '';
    const isLeap = /bis$/i.test(rawMonth);

    if (lang === 'ja') return `旧暦 ${isLeap ? '閏' : ''}${monthNum}月${dayNum}日`;
    if (lang === 'ko') return `음력 ${isLeap ? '윤' : ''}${monthNum}월 ${dayNum}일`;
    if (lang === 'de') return `Mondmonat ${isLeap ? 'Schalt-' : ''}${monthNum}, Tag ${dayNum}`;
    if (lang === 'fr') return `Mois lunaire ${isLeap ? 'biss. ' : ''}${monthNum}, J${dayNum}`;
    if (lang === 'es') return `Mes lunar ${isLeap ? 'bis. ' : ''}${monthNum}, día ${dayNum}`;
    return `Lunar ${isLeap ? 'Leap ' : ''}Month ${monthNum}, Day ${dayNum}`;
  } catch {
    return '';
  }
}

function formatSidebarDateTime(
  date: Date,
  lang: AppLang
): { gregorianLine: string; lunarLine: string; timeLine: string } {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  let gregorianLine: string;
  if (lang === 'zh' || lang === 'zh-TW' || lang === 'ja') {
    gregorianLine = `${year}年${month}月${day}日`;
  } else if (lang === 'ko') {
    gregorianLine = `${year}년 ${month}월 ${day}일`;
  } else {
    gregorianLine = new Intl.DateTimeFormat(INTL_LOCALES[lang] || 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(date);
  }

  const lunarLine = getChineseLunarMonthDay(date, lang);

  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  const seconds = pad2(date.getSeconds());

  return {
    gregorianLine,
    lunarLine,
    timeLine: `${hours}:${minutes}:${seconds}`
  };
}
