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
  Users
} from 'lucide-react';
import type { MailboxFolder, UserSummary, WorkspaceSection } from '@starry-mail/shared';
import type { FolderCounts } from '../lib/api.ts';
import { api } from '../lib/api.ts';
import { getInitial } from '../lib/format.ts';
import { INTL_LOCALES, localizeRoleName, tr, useI18n, type AppLang } from '../lib/i18n.tsx';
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
  onUserUpdated: (user: UserSummary) => void;
  onLogout: () => void;
  canSend?: boolean;
}

function SidebarClock({ lang }: { lang: AppLang }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const clockDisplay = formatSidebarDateTime(now, lang);
  return (
    <div
      data-testid="sidebar-clock"
      className="mt-auto border-t border-[var(--hairline-soft)] px-2.5 pt-2.5 pb-1"
    >
      <div className="text-[13px] font-medium text-[var(--ink-secondary)]">
        {clockDisplay.gregorianLine}
      </div>
      {clockDisplay.lunarLine && (
        <div className="mt-0.5 text-[12px] font-medium text-[var(--ink-muted)]">
          {clockDisplay.lunarLine}
        </div>
      )}
      <div className="mt-1 font-mono text-[20px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--ink)]">
        {clockDisplay.timeLine}
      </div>
    </div>
  );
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
  onUserUpdated,
  onLogout,
  canSend = true
}: NavigationPodProps) {
  const { lang, t } = useI18n();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(() => user.avatarUrl || '');

  useEffect(() => {
    setAvatarUrl(user.avatarUrl || '');
  }, [user.id, user.avatarUrl]);

  useEffect(() => {
    const syncAvatar = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: number; avatarUrl?: string }>).detail;
      if (detail && detail.userId === user.id) {
        setAvatarUrl(detail.avatarUrl || '');
      }
    };
    window.addEventListener('starrymail:avatar-changed', syncAvatar);
    return () => window.removeEventListener('starrymail:avatar-changed', syncAvatar);
  }, [user.id]);

  const folderNav: Array<{ key: MailboxFolder; label: string; icon: typeof Inbox; badge?: number }> = [
    { key: 'unified', label: t('inbox'), icon: Inbox, badge: counts.unifiedUnread },
    { key: 'otp', label: t('otpVault'), icon: KeyRound, badge: counts.otpCount },
    { key: 'starred', label: t('starred'), icon: Star, badge: counts.starredCount },
    { key: 'sent', label: t('sent'), icon: Send },
    { key: 'drafts', label: t('drafts'), icon: FileEdit, badge: counts.draftCount },
    { key: 'spam', label: t('spamFolder'), icon: ShieldAlert, badge: counts.spamCount },
    { key: 'trash', label: t('trash'), icon: Trash2, badge: counts.trashCount }
  ];

  const isAdminUser = user.role === 'admin' || user.effectiveRole?.permissions.includes('admin:console');

  const manageNav: Array<
    | { kind: 'section'; key: Exclude<WorkspaceSection, 'mail'>; label: string; icon: typeof Settings; badge?: number }
    | { kind: 'folder'; key: MailboxFolder; label: string; icon: typeof Globe; badge?: number }
  > = [
    { kind: 'section', key: 'manage-analysis', label: t('analysisPage'), icon: BarChart3 },
    { kind: 'section', key: 'manage-all-emails', label: t('allEmails'), icon: Globe },
    { kind: 'section', key: 'manage-users', label: t('userList'), icon: Users },
    { kind: 'section', key: 'manage-permissions', label: t('roleControl'), icon: ShieldCheck },
    { kind: 'section', key: 'manage-regkey', label: t('regKeys'), icon: Ticket },
    { kind: 'section', key: 'manage-system', label: t('systemSettings'), icon: SlidersHorizontal }
  ];

  return (
    <aside className="liquid-pod flex h-full w-full flex-col overflow-hidden rounded-[26px] select-none">
      {/* Brand + Language & Theme Pills */}
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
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
            aria-label={isDark ? t('switchThemeLight') : t('switchThemeDark')}
            className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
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
      <div className="thin-scroll flex flex-1 flex-col overflow-y-auto px-3 pb-3">
        <div className="mb-1 px-2.5 text-[10.5px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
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
                className={`flex h-[37px] w-full items-center justify-between rounded-xl px-2.5 text-[13px] transition cursor-pointer ${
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

          {!isAdminUser && (
            <button
              type="button"
              onClick={() => onSelectSection('settings-personal')}
              className={`flex h-7 w-full items-center gap-2.5 rounded-xl px-2.5 text-[12.5px] transition cursor-pointer ${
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
          )}
        </nav>

        {(user.role === 'admin' || user.effectiveRole?.permissions.includes('admin:console')) && (
          <div className="mt-2 border-t border-[var(--hairline-soft)] pt-2">
            <div className="mb-1 px-2.5 text-[10.5px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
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
                    className={`flex h-[37px] w-full items-center gap-2.5 rounded-xl px-2.5 text-[13px] transition cursor-pointer ${
                      active
                        ? 'bg-[var(--glass-selected)] font-semibold text-[var(--ink)] shadow-[0_4px_14px_-4px_rgba(15,23,42,0.10)]'
                        : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <IconComp
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`}
                    />
                    <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* 三排放大版实时日期、农历与秒级时间显示（独立子组件，避免整棵侧边栏每秒重渲染） */}
        <SidebarClock lang={lang} />
      </div>

      {/* Bottom Profile Badge + Popover */}
      <div className="relative border-t border-[var(--hairline-soft)] px-3.5 pt-2 pb-2.5 space-y-2">
        {profileMenuOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setProfileMenuOpen(false)} />
            <div className="liquid-sheet absolute bottom-full left-2 right-2 z-40 mb-2 rounded-2xl p-4 shadow-2xl space-y-3 backdrop-blur-2xl">
              <div className="flex flex-col items-center text-center space-y-1.5">
                <label className="group relative flex h-12 w-12 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-[var(--ink)] text-sm font-bold text-[var(--canvas)]">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    getInitial(user.name || user.email)
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                    {tr(lang, { zh: '更换', 'zh-TW': '更換', en: 'Edit', ja: '変更', ko: '변경', de: 'Ändern', fr: 'Modifier', es: 'Cambiar' })}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
                        window.dispatchEvent(
                          new CustomEvent('starrymail:toast', {
                            detail: {
                              message: tr(lang, { zh: '仅支持 JPEG / PNG / WebP 图片', 'zh-TW': '僅支援 JPEG / PNG / WebP 圖片', en: 'Only JPEG / PNG / WebP images supported', ja: 'JPEG / PNG / WebP 画像のみ対応', ko: 'JPEG / PNG / WebP 이미지만 지원', de: 'Nur JPEG / PNG / WebP unterstützt', fr: 'Seuls JPEG / PNG / WebP sont pris en charge', es: 'Solo JPEG / PNG / WebP' }),
                              isError: true
                            }
                          })
                        );
                        return;
                      }
                      if (file.size > 5 * 1024 * 1024) {
                        window.dispatchEvent(
                          new CustomEvent('starrymail:toast', {
                            detail: {
                              message: tr(lang, { zh: '图片过大（请小于 5 MB）', 'zh-TW': '圖片過大（請小於 5 MB）', en: 'Image too large (max 5 MB)', ja: '画像が大きすぎます（5MB未満）', ko: '이미지가 너무 큽니다 (최대 5MB)', de: 'Bild zu groß (max. 5 MB)', fr: 'Image trop lourde (max 5 Mo)', es: 'Imagen demasiado grande (máx. 5 MB)' }),
                              isError: true
                            }
                          })
                        );
                        return;
                      }
                      const prevAvatar = avatarUrl;
                      const reader = new FileReader();
                      reader.onerror = () => {
                        window.dispatchEvent(
                          new CustomEvent('starrymail:toast', {
                            detail: {
                              message: tr(lang, { zh: '读取图片文件失败', 'zh-TW': '讀取圖片檔案失敗', en: 'Failed to read image file', ja: '画像の読み込みに失敗しました', ko: '이미지 파일을 읽지 못했습니다', de: 'Bilddatei konnte nicht gelesen werden', fr: 'Échec de lecture de l’image', es: 'Error al leer la imagen' }),
                              isError: true
                            }
                          })
                        );
                      };
                      reader.onload = () => {
                        const img = new Image();
                        img.onerror = () => {
                          window.dispatchEvent(
                            new CustomEvent('starrymail:toast', {
                              detail: {
                                message: tr(lang, { zh: '图片已损坏或格式不受支持', 'zh-TW': '圖片已損壞或格式不支援', en: 'Invalid or corrupted image file', ja: '無効または破損した画像ファイルです', ko: '손상되었거나 지원되지 않는 이미지입니다', de: 'Ungültige oder beschädigte Bilddatei', fr: 'Image invalide ou corrompue', es: 'Imagen no válida o dañada' }),
                                isError: true
                              }
                            })
                          );
                        };
                        img.onload = () => {
                          const canvas = document.createElement('canvas');
                          canvas.width = 160;
                          canvas.height = 160;
                          const ctx = canvas.getContext('2d');
                          if (!ctx) return;
                          ctx.fillStyle = '#FFFFFF';
                          ctx.fillRect(0, 0, 160, 160);
                          const size = Math.min(img.width, img.height);
                          const sx = (img.width - size) / 2;
                          const sy = (img.height - size) / 2;
                          ctx.drawImage(img, sx, sy, size, size, 0, 0, 160, 160);
                          const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
                          void api
                            .updateProfile({ avatarUrl: dataUrl })
                            .then((res) => {
                              setAvatarUrl(dataUrl);
                              onUserUpdated(res.user);
                              window.dispatchEvent(
                                new CustomEvent('starrymail:avatar-changed', {
                                  detail: { userId: user.id, avatarUrl: dataUrl }
                                })
                              );
                            })
                            .catch((err: any) => {
                              setAvatarUrl(prevAvatar);
                              window.dispatchEvent(
                                new CustomEvent('starrymail:toast', {
                                  detail: { message: err?.message || t('operationFailed'), isError: true }
                                })
                              );
                            });
                        };
                        img.src = String(reader.result || '');
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      void api
                        .updateProfile({ avatarUrl: '' })
                        .then((res) => {
                          setAvatarUrl('');
                          onUserUpdated(res.user);
                          window.dispatchEvent(
                            new CustomEvent('starrymail:avatar-changed', {
                              detail: { userId: user.id, avatarUrl: '' }
                            })
                          );
                        })
                        .catch((err: any) => {
                          window.dispatchEvent(
                            new CustomEvent('starrymail:toast', {
                              detail: { message: err?.message || t('operationFailed'), isError: true }
                            })
                          );
                        });
                    }}
                    className="text-[10.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    {tr(lang, { zh: '移除头像', 'zh-TW': '移除頭像', en: 'Remove avatar', ja: 'アバターを削除', ko: '프로필 사진 제거', de: 'Avatar entfernen', fr: 'Supprimer l’avatar', es: 'Quitar avatar' })}
                  </button>
                )}
                <div className="text-sm font-semibold text-[var(--ink)] truncate max-w-full">
                  {user.name || user.email}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] truncate max-w-full">{user.email}</div>
                <span className="inline-flex rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                  {user.roleGroupName ? localizeRoleName(user.roleGroupName, lang) : user.role === 'admin' ? t('superAdmin') : t('standardMember')}
                </span>
              </div>

              <div className="space-y-1.5 border-t border-[var(--hairline-soft)] pt-2.5 text-[11.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-muted)] whitespace-nowrap">{t('sendLimitModeLabel')}</span>
                  <span className="shrink-0 whitespace-nowrap rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent)]">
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
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-muted)] whitespace-nowrap">
                    {t('maxAliasesLabel').replace(/\s*[（(][^）)]*[）)]\s*$/, '')}
                  </span>
                  <span className="shrink-0 whitespace-nowrap rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent)]">
                    {user.effectiveRole?.maxAliases && user.effectiveRole.maxAliases > 0
                      ? `${user.effectiveRole.maxAliases}`
                      : t('unlimited')}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen((v) => !v)}
          className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition hover:bg-[var(--glass-hover)] cursor-pointer"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--ink)] text-xs font-bold text-[var(--canvas)]">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              getInitial(user.name || user.email)
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-[var(--ink)]">{user.name || user.email}</span>
              {user.roleGroupName && (
                <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-1.5 text-[9.5px] font-semibold text-[var(--accent)]">
                  {localizeRoleName(user.roleGroupName, lang)}
                </span>
              )}
            </div>
            <div className="truncate text-[10.5px] text-[var(--ink-muted)]">{user.email}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="w-full rounded-xl bg-[var(--accent)] py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 cursor-pointer"
        >
          {t('signOut')}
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
