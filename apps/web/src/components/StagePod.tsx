import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  Check,
  CheckCheck,
  Command,
  Copy,
  Eraser,
  Inbox,
  KeyRound,
  LayoutGrid,
  List,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  User,
  X
} from 'lucide-react';
import type { AliasItem, EmailRecord, MailboxFolder } from '@starry-mail/shared';
import { getErrorMessage } from '../lib/errors.ts';
import { api } from '../lib/api.ts';
import { formatRelativeTime } from '../lib/format.ts';
import { tr, useI18n, type AppLang, type I18nKey } from '../lib/i18n.tsx';
import { GlassCheckbox } from './GlassCheckbox.tsx';
import { GlassDatePicker } from './GlassDatePicker.tsx';
import { glassConfirm } from './GlassDialog.tsx';
import { OtpVaultView } from './OtpVaultView.tsx';
import { prefetchEmailAttachments } from '../lib/attachment-cache.ts';
import { SenderAvatar } from './SenderAvatar.tsx';

interface StagePodProps {
  userId?: number;
  folder: MailboxFolder;
  activeAlias: AliasItem | null;
  items: EmailRecord[];
  loading: boolean;
  searchQuery: string;
  selectedEmailId: number | null;
  checkedIds: number[];
  onSearchChange: (q: string) => void;
  onOpenPalette: () => void;
  onToggleCheck: (id: number) => void;
  onToggleCheckAll: (visibleIds?: number[]) => void;
  onSelectEmail: (email: EmailRecord) => void;
  onToggleStar: (email: EmailRecord) => void;
  onCopyOtp: (code: string) => void;
  onBatchRead: (isRead: boolean) => void;
  onTrash: (ids: number[]) => void;
  onRestore: (ids: number[]) => void;
  onPermanentDelete: (ids: number[]) => void;
  onMarkSpam?: (ids: number[], isSpam: boolean) => void;
  onEmptyTrash: () => void;
  onRefresh: () => void;
  onClearAliasFilter: () => void;
  canTrash?: boolean;
  canPermanentDelete?: boolean;
  total?: number;
  allType?: 'all' | 'inbound' | 'outbound' | 'trash' | 'noone';
  allSort?: 'asc' | 'desc';
  allOwnerFilter?: { id: number; email: string } | null;
  allAliasFilter?: { id: number; address: string } | null;
  allGrouped?: boolean;
  onChangeAllType?: (next: 'all' | 'inbound' | 'outbound' | 'trash' | 'noone') => void;
  onToggleAllSort?: () => void;
  onToggleAllGrouped?: () => void;
  onSelectOwnerFilter?: (owner: { id: number; email: string } | null) => void;
  onSelectAllAliasFilter?: (alias: { id: number; address: string } | null) => void;
  onLoadMore?: () => void;
  onNotify?: (msg: string, isError?: boolean) => void;
  onVisibleIdsChange?: (ids: number[]) => void;
}

const FOLDER_TITLE_KEYS: Record<MailboxFolder, I18nKey> = {
  unified: 'folderTitleUnified',
  otp: 'folderTitleOtp',
  unread: 'folderTitleUnread',
  starred: 'folderTitleStarred',
  sent: 'folderTitleSent',
  drafts: 'folderTitleDrafts',
  spam: 'spamFolder',
  trash: 'folderTitleTrash',
  all: 'folderTitleAll'
};

function renderStatusPill(status: EmailRecord['status'], t: (k: I18nKey) => string, lang: AppLang) {
  if (status === 'delivered') {
    return (
      <span className="inline-flex items-center rounded-full bg-[var(--emerald-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--emerald)]">
        {t('statusDelivered')}
      </span>
    );
  }
  if (status === 'opened') {
    return (
      <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
        {t('statusOpened')}
      </span>
    );
  }
  if (status === 'bounced' || status === 'failed' || status === 'complained') {
    return (
      <span className="inline-flex items-center rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--danger)]">
        {status === 'bounced' ? t('statusBounced') : status === 'complained' ? t('statusComplained') : t('statusFailed')}
      </span>
    );
  }
  if (status === 'deferred' || status === 'queued') {
    return (
      <span className="inline-flex items-center rounded-full bg-[var(--amber-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--amber)]">
        {status === 'deferred'
          ? tr(lang, { zh: '延迟投递', 'zh-TW': '延遲投遞', en: 'Deferred', ja: '遅延', ko: '지연됨', de: 'Verzögert', fr: 'Différé', es: 'Diferido' })
          : tr(lang, { zh: '队列中', 'zh-TW': '佇列中', en: 'Queued', ja: '送信待ち', ko: '대기 중', de: 'In Warteschlange', fr: 'En attente', es: 'En cola' })}
      </span>
    );
  }
  if (status === 'sent') {
    return (
      <span className="inline-flex items-center rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ink-muted)]">
        {t('statusSent')}
      </span>
    );
  }
  return null;
}

export function StagePod({
  userId,
  folder,
  activeAlias,
  items,
  loading,
  searchQuery,
  selectedEmailId,
  checkedIds,
  onSearchChange,
  onOpenPalette,
  onToggleCheck,
  onToggleCheckAll,
  onSelectEmail,
  onToggleStar,
  onCopyOtp,
  onBatchRead,
  onTrash,
  onRestore,
  onPermanentDelete,
  onMarkSpam,
  onEmptyTrash,
  onRefresh,
  onClearAliasFilter,
  canTrash = true,
  canPermanentDelete = true,
  total,
  allType = 'all',
  allSort = 'desc',
  allOwnerFilter = null,
  allAliasFilter = null,
  allGrouped = true,
  onChangeAllType,
  onToggleAllSort,
  onToggleAllGrouped,
  onSelectOwnerFilter,
  onSelectAllAliasFilter,
  onLoadMore,
  onNotify,
  onVisibleIdsChange
}: StagePodProps) {
  const { lang, t } = useI18n();
  const readBlockedPref = () => {
    try {
      const key = userId ? `starrymail.blockExternalImages.${userId}` : 'starrymail.blockExternalImages';
      return localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  };
  const [blockExternalImages, setBlockExternalImages] = useState(readBlockedPref);

  useEffect(() => {
    setBlockExternalImages(readBlockedPref());
    const onChanged = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: number; blocked?: boolean }>).detail;
      if (!detail || detail.userId === undefined || detail.userId === userId) {
        setBlockExternalImages(Boolean(detail?.blocked));
      }
    };
    window.addEventListener('starrymail:block-images-changed', onChanged);
    return () => window.removeEventListener('starrymail:block-images-changed', onChanged);
  }, [userId]);

  const [copiedOtpId, setCopiedOtpId] = useState<number | null>(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
  const [cleanSender, setCleanSender] = useState('');
  const [cleanRecipient, setCleanRecipient] = useState('');
  const [cleanSubject, setCleanSubject] = useState('');
  const [cleanMatchMode, setCleanMatchMode] = useState<'contains' | 'prefix' | 'eq'>('contains');
  const [cleanOnlyDeleted, setCleanOnlyDeleted] = useState(false);
  const [cleanStartDate, setCleanStartDate] = useState('');
  const [cleanEndDate, setCleanEndDate] = useState('');
  const [cleaning, setCleaning] = useState(false);
  const hoverPrefetchTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (hoverPrefetchTimerRef.current !== null) {
        window.clearTimeout(hoverPrefetchTimerRef.current);
      }
    };
  }, []);
  const [quickFilter, setQuickFilter] = useState<'all' | 'unread' | 'hasAttachment' | 'hasOtp' | 'starred'>('all');
  useEffect(() => {
    setQuickFilter('all');
  }, [folder, activeAlias?.id]);
  const visibleItems = useMemo(() => {
    if (quickFilter === 'unread') return items.filter((item) => !item.isRead);
    if (quickFilter === 'hasAttachment') {
      return items.filter((item) => Boolean(item.attachments && item.attachments.length > 0));
    }
    if (quickFilter === 'hasOtp') return items.filter((item) => Boolean(item.otpCode));
    if (quickFilter === 'starred') return items.filter((item) => Boolean(item.isStarred));
    return items;
  }, [items, quickFilter]);
  const visibleIds = useMemo(() => visibleItems.map((item) => item.id), [visibleItems]);
  useEffect(() => {
    onVisibleIdsChange?.(visibleIds);
  }, [visibleIds, onVisibleIdsChange]);
  const allChecked = visibleItems.length > 0 && visibleItems.every((item) => checkedIds.includes(item.id));
  const isTrash = folder === 'trash';

  useEffect(() => {
    if (!cleanupModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setCleanupModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [cleanupModalOpen]);

  const spotlightOtps = useMemo(
    () => (folder === 'unified' && !searchQuery ? items.filter((item) => Boolean(item.otpCode)).slice(0, 3) : []),
    [folder, searchQuery, items]
  );

  function handleOtpClick(id: number, code: string) {
    onCopyOtp(code);
    setCopiedOtpId(id);
    window.setTimeout(() => setCopiedOtpId((prev) => (prev === id ? null : prev)), 1300);
  }

  const groupedAuditSections = useMemo(() => {
    if (folder !== 'all' || !allGrouped) return [];
    const groups = new Map<
      string,
      {
        key: string;
        userId: number;
        ownerEmail: string;
        ownerRole: 'admin' | 'member';
        aliasId: number;
        aliasAddress: string;
        aliasIsPrimary: boolean;
        inboundCount: number;
        outboundCount: number;
        items: EmailRecord[];
      }
    >();
    for (const item of visibleItems) {
      const key = `${item.userId}:${item.aliasId}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          key,
          userId: item.userId,
          ownerEmail: item.ownerEmail || `#${item.userId}`,
          ownerRole: item.ownerRole === 'admin' ? 'admin' : 'member',
          aliasId: item.aliasId,
          aliasAddress: item.aliasAddress,
          aliasIsPrimary: Boolean(item.aliasIsPrimary),
          inboundCount: 0,
          outboundCount: 0,
          items: []
        };
        groups.set(key, group);
      }
      if (item.direction === 'outbound') group.outboundCount++;
      else group.inboundCount++;
      group.items.push(item);
    }
    return Array.from(groups.values());
  }, [folder, allGrouped, visibleItems]);

  function renderEmailRow(item: EmailRecord, hideGroupedMeta = false) {
    const isSelected = selectedEmailId === item.id;
    const isChecked = checkedIds.includes(item.id);
    const isRowDeleted = Boolean(item.deletedAt);
    const isRowTrashView = isTrash || (folder === 'all' && isRowDeleted);
    const isUnread = !item.isRead && !item.isDraft && !isRowDeleted;
    const counterparty =
      item.direction === 'outbound'
        ? t('toRecipientPrefix', { recipient: item.toList?.[0]?.address || t('noRecipient') })
        : item.fromName || item.fromAddress;

    return (
      <div
        key={item.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectEmail(item)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectEmail(item);
          }
        }}
        onMouseEnter={() => {
          if (!item.attachments?.length) return;
          const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
          if (nav.connection?.saveData) return;
          if (hoverPrefetchTimerRef.current !== null) {
            window.clearTimeout(hoverPrefetchTimerRef.current);
          }
          hoverPrefetchTimerRef.current = window.setTimeout(() => {
            hoverPrefetchTimerRef.current = null;
            prefetchEmailAttachments(item);
          }, 350);
        }}
        onMouseLeave={() => {
          if (hoverPrefetchTimerRef.current !== null) {
            window.clearTimeout(hoverPrefetchTimerRef.current);
            hoverPrefetchTimerRef.current = null;
          }
        }}
        className={`group flex items-center gap-2.5 sm:gap-3.5 rounded-2xl px-2.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
          isSelected
            ? 'bg-[var(--glass-selected)] shadow-[0_8px_24px_-8px_rgba(0,122,255,0.20)]'
            : isChecked
            ? 'bg-[var(--accent-soft)]'
            : 'hover:bg-[var(--glass-hover)]'
        }`}
      >
        <GlassCheckbox
          size="sm"
          checked={isChecked}
          stopPropagation
          ariaLabel={item.subject || counterparty || t('noSubject')}
          onChange={() => onToggleCheck(item.id)}
          className={
            isChecked || checkedIds.length > 0 ? 'opacity-100' : 'opacity-65 lg:opacity-0 lg:group-hover:opacity-100'
          }
        />

        <SenderAvatar
          email={item.direction === 'outbound' ? item.toList?.[0]?.address || item.fromAddress : item.fromAddress}
          name={counterparty}
          avatarUrl={item.direction === 'outbound' ? null : item.fromAvatarUrl}
          blockExternalImages={blockExternalImages}
          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-strong)] text-xs font-bold text-[var(--ink)] shadow-xs"
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
              {isUnread && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]" />
              )}
              {folder === 'all' && (
                <span
                  className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    item.direction === 'outbound'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                  }`}
                >
                  {item.direction === 'outbound' ? t('directionOutboundTag') : t('directionInboundTag')}
                </span>
              )}
              <span
                className={`truncate text-[14px] ${
                  isUnread ? 'font-semibold text-[var(--ink)]' : 'font-medium text-[var(--ink-secondary)]'
                }`}
              >
                {counterparty}
              </span>
              {item.direction === 'inbound' &&
                item.fromAddress &&
                item.fromName &&
                item.fromName !== item.fromAddress && (
                  <span className="hidden sm:inline truncate text-[11.5px] text-[var(--ink-muted)]">
                    &lt;{item.fromAddress}&gt;
                  </span>
                )}
              {!hideGroupedMeta && (
                <>
                  {folder === 'all' ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAllAliasFilter?.(
                          allAliasFilter?.id === item.aliasId
                            ? null
                            : { id: item.aliasId, address: item.aliasAddress }
                        );
                      }}
                      className="hidden md:inline-flex items-center gap-1 truncate rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <span className="text-[var(--ink-muted)]">
                        {item.direction === 'outbound'
                          ? tr(lang, { zh: '发:', 'zh-TW': '發:', en: 'From:', ja: '送信:', ko: '발신:', de: 'Von:', fr: 'De :', es: 'De:' })
                          : tr(lang, { zh: '收:', 'zh-TW': '收:', en: 'To:', ja: '受信:', ko: '수신:', de: 'An:', fr: 'À :', es: 'Para:' })}
                      </span>
                      {item.aliasAddress}
                    </button>
                  ) : (
                    <span className="hidden md:inline-flex items-center gap-1 truncate rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ink-muted)]">
                      <span>
                        {item.direction === 'outbound'
                          ? tr(lang, { zh: '发:', 'zh-TW': '發:', en: 'From:', ja: '送信:', ko: '발신:', de: 'Von:', fr: 'De :', es: 'De:' })
                          : tr(lang, { zh: '收:', 'zh-TW': '收:', en: 'To:', ja: '受信:', ko: '수신:', de: 'An:', fr: 'À :', es: 'Para:' })}
                      </span>
                      {item.aliasAddress}
                    </span>
                  )}
                  {folder === 'all' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.userId === 0) {
                          onChangeAllType?.('noone');
                        } else if (item.ownerEmail) {
                          onSelectOwnerFilter?.(
                            allOwnerFilter?.id === item.userId
                              ? null
                              : { id: item.userId, email: item.ownerEmail }
                          );
                        }
                      }}
                      className={`inline-flex max-w-[200px] truncate items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer ${
                        item.userId === 0
                          ? 'border border-amber-500/40 bg-amber-500/20 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/18 dark:text-amber-200'
                          : 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white'
                      }`}
                    >
                      <User className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">
                        {item.userId === 0 ? t('unclaimedBadge') : t('ownerUserBadge', { email: item.ownerEmail || `#${item.userId}` })}
                      </span>
                    </button>
                  )}
                </>
              )}
              {folder === 'all' && isRowDeleted && (
                <span className="inline-flex shrink-0 items-center rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--danger)]">
                  {t('deletedEmailTag')}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isRowTrashView ? (
                <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
                  {canTrash && (
                    <button
                      type="button"
                      onClick={() => onRestore([item.id])}
                      className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{t('restore')}</span>
                    </button>
                  )}
                  {canPermanentDelete && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (
                          await glassConfirm({
                            title: t('permanentDelete'),
                            message: tr(lang, {
                              zh: '确定永久删除这封邮件吗？此操作不可撤销。',
                              'zh-TW': '確定永久刪除這封郵件嗎？此操作不可復原。',
                              en: 'Permanently delete this email? This cannot be undone.',
                              ja: 'このメールを完全に削除しますか？',
                              ko: '이 메일을 영구 삭제할까요?',
                              de: 'Diese E-Mail endgültig löschen?',
                              fr: 'Supprimer définitivement cet e-mail ?',
                              es: '¿Eliminar definitivamente este correo?'
                            }),
                            danger: true
                          })
                        ) {
                          onPermanentDelete([item.id]);
                        }
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ) : (
                <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onToggleStar(item)}
                    aria-label={t('starAction')}
                    className={`rounded-full p-1 transition cursor-pointer ${
                      item.isStarred
                        ? 'text-amber-500'
                        : 'text-[var(--ink-muted)] opacity-75 lg:opacity-0 lg:group-hover:opacity-100 hover:text-[var(--ink)]'
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${item.isStarred ? 'fill-amber-400' : ''}`} />
                  </button>
                  {canTrash && (
                    <button
                      type="button"
                      onClick={() => onTrash([item.id])}
                      aria-label={t('moveToTrashTitle')}
                      className="rounded-full p-1 text-[var(--ink-muted)] opacity-75 lg:opacity-0 transition lg:group-hover:opacity-100 hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
              <span className="tabular-nums text-xs text-[var(--ink-muted)]">
                {formatRelativeTime(item.deletedAt || item.createdAt, lang)}
              </span>
            </div>
          </div>

          <div className="mt-1 flex items-center gap-2">
            {item.otpCode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOtpClick(item.id, item.otpCode!);
                }}
                className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
              >
                {copiedOtpId === item.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{item.otpCode}</span>
              </button>
            )}
            {item.direction === 'outbound' && !item.isDraft && renderStatusPill(item.status, t, lang)}
            <span
              className={`truncate text-[14.5px] ${
                isUnread ? 'font-semibold text-[var(--ink)]' : 'font-medium text-[var(--ink)]'
              }`}
            >
              {item.subject || t('noSubject')}
            </span>
          </div>

          <p className="mt-0.5 truncate text-[13px] text-[var(--ink-muted)]">{item.snippet || ' '}</p>
        </div>
      </div>
    );
  }

  return (
    <section className="liquid-pod relative flex h-full w-full flex-col overflow-hidden rounded-[20px] sm:rounded-[26px]">
      {/* Single Clean Floating Header */}
      <header className="flex flex-col gap-2.5 border-b border-[var(--hairline-soft)] px-3.5 py-3 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-[17px] sm:text-[20px] font-semibold tracking-tight text-[var(--ink)]">
                  {activeAlias ? activeAlias.address : t(FOLDER_TITLE_KEYS[folder])}
                </h1>
                <span className="tabular-nums rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[11px] sm:text-xs font-medium text-[var(--ink-muted)]">
                  {folder === 'all' && typeof total === 'number' ? total : items.length}
                </span>
                {activeAlias && (
                  <button
                    type="button"
                    onClick={onClearAliasFilter}
                    className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                  >
                    <span>{t('backToAll')}</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
                {isTrash && canPermanentDelete && items.length > 0 && checkedIds.length === 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (
                        await glassConfirm({
                          title: t('emptyTrash'),
                          message: tr(lang, {
                            zh: '确定清空回收站中的所有邮件吗？此操作不可撤销。',
                            'zh-TW': '確定清空回收站中的所有郵件嗎？此操作不可復原。',
                            en: 'Empty all emails in Trash permanently? This cannot be undone.',
                            ja: 'ゴミ箱のすべてのメールを完全に削除しますか？',
                            ko: '휴지통의 모든 메일을 영구 삭제할까요?',
                            de: 'Papierkorb endgültig leeren? Dies kann nicht rückgängig gemacht werden.',
                            fr: 'Vider définitivement la corbeille ? Action irréversible.',
                            es: '¿Vaciar definitivamente la papelera? No se puede deshacer.'
                          }),
                          danger: true
                        })
                      ) {
                        onEmptyTrash();
                      }
                    }}
                    className="inline-flex h-6 items-center rounded-full bg-[var(--danger-soft)] px-2.5 text-[11px] font-semibold text-[var(--danger)] cursor-pointer"
                  >
                    {t('emptyTrash')}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Dynamic Batch Controls */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {checkedIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1 rounded-full border border-[var(--glass-border)] bg-[var(--glass-strong)] px-1.5 sm:px-2 py-1 shadow-sm">
                <span className="tabular-nums rounded-full bg-[var(--accent-soft)] px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-xs font-semibold text-[var(--accent)]">
                  {t('selectedCount', { count: checkedIds.length })}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleCheckAll(visibleIds)}
                  className="inline-flex h-7 items-center rounded-full px-2 sm:px-2.5 text-[11px] sm:text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {allChecked ? t('unselectAll') : t('selectAll')}
                </button>
                {!isTrash ? (
                  <>
                    {canTrash && folder !== 'all' && (
                      <button
                        type="button"
                        onClick={() => onBatchRead(true)}
                        className="inline-flex h-7 items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] sm:text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>{t('markRead')}</span>
                      </button>
                    )}
                    {canTrash && folder === 'all' && (
                      <button
                        type="button"
                        onClick={() => onRestore(checkedIds)}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-[var(--accent)] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t('restoreSelected')}</span>
                      </button>
                    )}
                    {onMarkSpam && folder !== 'sent' && folder !== 'drafts' && folder !== 'all' && (folder === 'spam' || canTrash) && (
                      <button
                        type="button"
                        onClick={() => onMarkSpam(checkedIds, folder !== 'spam')}
                        className="inline-flex h-7 items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] sm:text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>{folder === 'spam' ? t('notSpamBtn') : t('markSpamBtn')}</span>
                      </button>
                    )}
                    {canTrash && (
                      <button
                        type="button"
                        onClick={() => onTrash(checkedIds)}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('delete')}</span>
                      </button>
                    )}
                    {canPermanentDelete && folder === 'all' && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            await glassConfirm({
                              title: t('permanentDelete'),
                              message: tr(lang, {
                                zh: `确定永久删除选中的 ${checkedIds.length} 封邮件吗？此操作不可撤销。`,
                                'zh-TW': `確定永久刪除選取的 ${checkedIds.length} 封郵件嗎？此操作不可復原。`,
                                en: `Permanently delete ${checkedIds.length} selected emails? This cannot be undone.`,
                                ja: `選択した ${checkedIds.length} 件のメールを完全削除しますか？`,
                                ko: `선택한 메일 ${checkedIds.length}건을 영구 삭제할까요?`,
                                de: `${checkedIds.length} ausgewählte E-Mails endgültig löschen?`,
                                fr: `Supprimer définitivement ${checkedIds.length} e-mails ?`,
                                es: `¿Eliminar definitivamente ${checkedIds.length} correos?`
                              }),
                              danger: true
                            })
                          ) {
                            onPermanentDelete(checkedIds);
                          }
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('permanentDelete')}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {canTrash && (
                      <button
                        type="button"
                        onClick={() => onRestore(checkedIds)}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 sm:px-3 text-[11px] sm:text-xs font-semibold text-white cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t('restoreSelected')}</span>
                      </button>
                    )}
                    {canPermanentDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            await glassConfirm({
                              title: t('permanentDelete'),
                              message: tr(lang, {
                                zh: `确定永久删除选中的 ${checkedIds.length} 封邮件吗？此操作不可撤销。`,
                                'zh-TW': `確定永久刪除選取的 ${checkedIds.length} 封郵件嗎？此操作不可復原。`,
                                en: `Permanently delete ${checkedIds.length} selected emails? This cannot be undone.`,
                                ja: `選択した ${checkedIds.length} 件のメールを完全削除しますか？`,
                                ko: `선택한 메일 ${checkedIds.length}건을 영구 삭제할까요?`,
                                de: `${checkedIds.length} ausgewählte E-Mails endgültig löschen?`,
                                fr: `Supprimer définitivement ${checkedIds.length} e-mails ?`,
                                es: `¿Eliminar definitivamente ${checkedIds.length} correos?`
                              }),
                              danger: true
                            })
                          ) {
                            onPermanentDelete(checkedIds);
                          }
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('permanentDelete')}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <>
                {visibleItems.length > 0 && folder !== 'otp' && (
                  <button
                    type="button"
                    onClick={() => onToggleCheckAll(visibleIds)}
                    className="liquid-pill inline-flex h-8 sm:h-9 items-center rounded-full px-2.5 sm:px-3 text-[11px] sm:text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    {t('selectAll')}
                  </button>
                )}

                <div className="flex h-9 w-[220px] md:w-[256px] items-center gap-2 rounded-full border border-[var(--glass-border)] bg-[var(--surface-input)] px-3.5 focus-within:border-[var(--accent)]">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                  <input
                    id="search-emails-desktop"
                    name="searchEmails"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={t('searchPlaceholder')}
                    className="h-full min-w-0 flex-1 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label={t('close')}
                      className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenPalette}
                      aria-label={t('commandPaletteTitle')}
                      className="inline-flex items-center gap-0.5 rounded-md bg-[var(--glass-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)] cursor-pointer"
                    >
                      <Command className="h-2.5 w-2.5" />
                      <span>K</span>
                    </button>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setManualRefreshing(true);
                onRefresh();
                setTimeout(() => setManualRefreshing(false), 650);
              }}
              aria-label={t('refresh')}
              className={`liquid-pill flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition cursor-pointer ${
                manualRefreshing || loading
                  ? 'border-[var(--accent-border)] text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${manualRefreshing || loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Admin Global Mail Filter Bar */}
        {folder === 'all' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline-soft)] pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="no-scrollbar inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-0.5">
                {(
                  [
                    { id: 'all', label: t('allTypeAll') },
                    { id: 'inbound', label: t('allTypeInbound') },
                    { id: 'outbound', label: t('allTypeOutbound') },
                    { id: 'noone', label: t('allTypeNoone') },
                    { id: 'trash', label: t('allTypeTrash') }
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeAllType?.(tab.id)}
                    className={`h-7 rounded-full px-2.5 text-[11px] transition cursor-pointer ${
                      allType === tab.id
                        ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-xs'
                        : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {allOwnerFilter && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectOwnerFilter?.(null);
                    onSelectAllAliasFilter?.(null);
                  }}
                  aria-label={t('clearUserFilterBtn')}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                >
                  <User className="h-3 w-3" />
                  <span>{t('filteringByUserLabel', { email: allOwnerFilter.email })}</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {allAliasFilter && (
                <button
                  type="button"
                  onClick={() => onSelectAllAliasFilter?.(null)}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--glass-selected)] px-2.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                >
                  <Mail className="h-3 w-3" />
                  <span>{allAliasFilter.address}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <div className="no-scrollbar inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!allGrouped) onToggleAllGrouped?.();
                  }}
                  className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] transition cursor-pointer ${
                    allGrouped
                      ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-xs'
                      : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" />
                  <span>{t('viewModeGrouped')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (allGrouped) onToggleAllGrouped?.();
                  }}
                  className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] transition cursor-pointer ${
                    !allGrouped
                      ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-xs'
                      : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  <List className="h-3 w-3" />
                  <span>{t('viewModeTimeline')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onToggleAllSort?.()}
                className="liquid-pill inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              >
                <ArrowDownUp className="h-3 w-3 text-[var(--accent)]" />
                <span>{allSort === 'asc' ? t('sortOldestFirst') : t('sortNewestFirst')}</span>
              </button>

              <button
                type="button"
                onClick={() => setCleanupModalOpen(true)}
                className="liquid-pill inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
              >
                <Eraser className="h-3 w-3" />
                <span>{t('batchCleanEmailsBtn')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Quick Filter Pills */}
        {folder !== 'otp' && (
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                {
                  key: 'all',
                  label: tr(lang, { zh: '全部', 'zh-TW': '全部', en: 'All', ja: 'すべて', ko: '전체', de: 'Alle', fr: 'Tous', es: 'Todos' })
                },
                {
                  key: 'unread',
                  label: tr(lang, { zh: '未读', 'zh-TW': '未讀', en: 'Unread', ja: '未読', ko: '읽지 않음', de: 'Ungelesen', fr: 'Non lus', es: 'No leídos' })
                },
                {
                  key: 'hasAttachment',
                  label: tr(lang, { zh: '有附件', 'zh-TW': '有附件', en: 'Attachments', ja: '添付あり', ko: '첨부파일', de: 'Anhänge', fr: 'Pièces jointes', es: 'Adjuntos' })
                },
                {
                  key: 'hasOtp',
                  label: tr(lang, { zh: '含验证码', 'zh-TW': '含驗證碼', en: 'OTP', ja: '認証コード', ko: '인증 코드', de: 'OTP', fr: 'Code OTP', es: 'OTP' })
                },
                {
                  key: 'starred',
                  label: tr(lang, { zh: '已加星标', 'zh-TW': '已加星標', en: 'Starred', ja: 'スター付き', ko: '별표', de: 'Markiert', fr: 'Favoris', es: 'Destacados' })
                }
              ] as const
            ).map((pill) => {
              const active = quickFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setQuickFilter(pill.key)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'border border-[var(--glass-border)] bg-[var(--surface-input)] text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Body */}
      {folder === 'otp' ? (
        <div className="thin-scroll flex flex-1 flex-col overflow-y-auto">
          <OtpVaultView userId={userId} items={items} onCopyOtp={onCopyOtp} onOpenEmail={onSelectEmail} />
          {typeof total === 'number' && total > items.length && onLoadMore && (
            <div className="flex justify-center pb-24 pt-2 lg:pb-6">
              <button
                type="button"
                disabled={loading}
                onClick={onLoadMore}
                className="liquid-pill inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--glass-hover)] disabled:opacity-50 cursor-pointer"
              >
                <span>{t('loadMoreEmailsBtn', { loaded: items.length, total })}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="thin-scroll flex-1 overflow-y-auto px-2.5 py-3 pb-24 lg:pb-5 sm:px-5 sm:py-4 space-y-5">
          {/* Luminous Spotlight OTP Chips */}
          {spotlightOtps.length > 0 && (
            <div>
              <div className="mb-2.5 flex items-center gap-1.5 px-2 text-[11px] font-semibold text-[var(--ink-muted)]">
                <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{t('recentOtpsHint')}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {spotlightOtps.map((otpMail) => {
                  const isCopied = copiedOtpId === otpMail.id;
                  return (
                    <div
                      key={`otp-card-${otpMail.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOtpClick(otpMail.id, otpMail.otpCode!)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOtpClick(otpMail.id, otpMail.otpCode!);
                        }
                      }}
                      className="group flex items-center justify-between gap-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-strong)] px-4 py-3 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.12)] transition hover:-translate-y-0.5 hover:border-[var(--accent-border)] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="tabular-nums font-mono text-xl font-bold tracking-wider text-[var(--accent)]">
                          {otpMail.otpCode}
                        </div>
                        <div className="truncate text-[11px] text-[var(--ink-muted)]">
                          {otpMail.fromName || otpMail.fromAddress}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEmail(otpMail);
                        }}
                        className="liquid-pill shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {isCopied ? t('copied') : t('originalEmailBtn')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty State */}
          {visibleItems.length === 0 && !loading && (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <div className="liquid-pill mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--ink-muted)]">
                {isTrash ? <Trash2 className="h-5 w-5" /> : <Inbox className="h-5 w-5" />}
              </div>
              {(items.length > 0 && quickFilter !== 'all') || searchQuery.trim() !== '' ? (
                <>
                  <p className="text-sm font-semibold text-[var(--ink)]">
                    {tr(lang, {
                      zh: '当前筛选条件下暂无匹配邮件',
                      'zh-TW': '目前篩選條件下暫無相符郵件',
                      en: 'No emails match the current filter',
                      ja: '現在のフィルターに一致するメールはありません',
                      ko: '현재 필터와 일치하는 메일이 없습니다',
                      de: 'Keine E-Mails entsprechen dem Filter',
                      fr: 'Aucun e-mail ne correspond au filtre',
                      es: 'Ningún correo coincide con el filtro'
                    })}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickFilter('all');
                      if (searchQuery.trim() !== '') onSearchChange('');
                    }}
                    className="liquid-pill mt-3 rounded-full px-4 py-1.5 text-xs font-semibold text-[var(--accent)] cursor-pointer"
                  >
                    {tr(lang, {
                      zh: '清除筛选',
                      'zh-TW': '清除篩選',
                      en: 'Clear filter',
                      ja: 'フィルターをクリア',
                      ko: '필터 지우기',
                      de: 'Filter zurücksetzen',
                      fr: 'Effacer le filtre',
                      es: 'Limpiar filtro'
                    })}
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-[var(--ink)]">
                    {isTrash ? t('trashEmptyTitle') : t('inboxEmptyTitle')}
                  </p>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    {t('emptyHint')}
                  </p>
                </>
              )}
            </div>
          )}

          {/* Grouped by User -> Created Mailbox View OR Borderless Timeline Stream */}
          {folder === 'all' && allGrouped ? (
            <div className="space-y-4">
              {groupedAuditSections.map((group) => (
                <div
                  key={group.key}
                  className="overflow-hidden rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)]/75"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-4 py-2.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (group.userId === 0) {
                            onChangeAllType?.('noone');
                          } else {
                            onSelectOwnerFilter?.(
                              allOwnerFilter?.id === group.userId
                                ? null
                                : { id: group.userId, email: group.ownerEmail }
                            );
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          group.userId === 0
                            ? 'border border-orange-400/35 bg-orange-500/15 text-orange-700 hover:bg-orange-500/25 dark:text-orange-300'
                            : group.ownerRole === 'admin'
                            ? 'border border-amber-500/40 bg-amber-500/20 text-amber-800 hover:bg-amber-500/28 dark:border-amber-400/35 dark:bg-amber-400/18 dark:text-amber-200 dark:hover:bg-amber-400/26'
                            : 'border border-sky-500/35 bg-sky-500/20 text-sky-800 hover:bg-sky-500/28 dark:border-sky-400/35 dark:bg-sky-400/18 dark:text-sky-200 dark:hover:bg-sky-400/26'
                        }`}
                      >
                        <User className="h-3 w-3" />
                        <span>
                          {group.userId === 0
                            ? t('unclaimedBadge')
                            : `${group.ownerRole === 'admin' ? t('adminRoleBadge') : t('memberRoleBadge')} · ${group.ownerEmail}`}
                        </span>
                      </button>

                      <span className="text-[var(--ink-muted)]">/</span>

                      <button
                        type="button"
                        onClick={() => {
                          onSelectOwnerFilter?.({ id: group.userId, email: group.ownerEmail });
                          onSelectAllAliasFilter?.(
                            allAliasFilter?.id === group.aliasId
                              ? null
                              : { id: group.aliasId, address: group.aliasAddress }
                          );
                        }}
                        className="liquid-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-[var(--ink)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Mail className="h-3 w-3 text-[var(--accent)]" />
                        <span>{group.aliasAddress}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${
                            group.aliasIsPrimary
                              ? 'border border-violet-500/35 bg-violet-500/20 text-violet-800 dark:border-violet-400/35 dark:bg-violet-400/18 dark:text-violet-200'
                              : 'border border-teal-500/35 bg-teal-500/20 text-teal-800 dark:border-teal-400/35 dark:bg-teal-400/18 dark:text-teal-200'
                          }`}
                        >
                          {group.aliasIsPrimary ? t('primaryMailboxTag') : t('selfCreatedAliasTag')}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5 text-[11px] font-semibold tabular-nums">
                      <span className="text-[var(--emerald)]">
                        {t('inboundShortCount', { count: group.inboundCount })}
                      </span>
                      <span className="text-[var(--accent)]">
                        {t('outboundShortCount', { count: group.outboundCount })}
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--hairline-soft)] px-1.5 py-1">
                    {group.items.map((item) => renderEmailRow(item, true))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[var(--hairline-soft)]">
              {visibleItems.map((item) => renderEmailRow(item, false))}
            </div>
          )}

          {typeof total === 'number' && total > items.length && onLoadMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={onLoadMore}
                className="liquid-pill inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--glass-hover)] disabled:opacity-50 cursor-pointer"
              >
                <span>{t('loadMoreEmailsBtn', { loaded: items.length, total })}</span>
              </button>
            </div>
          )}
        </div>
      )}
      {cleanupModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('batchCleanEmailsBtn')}
          onClick={() => setCleanupModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (cleaning) return;
              const hasCondition = Boolean(
                cleanSender.trim() ||
                  cleanRecipient.trim() ||
                  cleanSubject.trim() ||
                  cleanStartDate ||
                  cleanEndDate ||
                  cleanOnlyDeleted ||
                  allOwnerFilter?.id
              );
              if (!hasCondition) {
                onNotify?.(
                  tr(lang, {
                    zh: '请至少填写一个清理条件（或勾选仅清理回收站），避免误删全站邮件',
                    'zh-TW': '請至少填寫一個清理條件，避免誤刪全站郵件',
                    en: 'Please specify at least one filter before bulk cleanup',
                    ja: '一括削除の前に少なくとも1つの条件を指定してください',
                    ko: '일괄 정리 전에 최소 하나의 조건을 입력하세요',
                    de: 'Bitte mindestens einen Filter angeben',
                    fr: 'Veuillez indiquer au moins un filtre',
                    es: 'Indica al menos un filtro antes de limpiar'
                  }),
                  true
                );
                return;
              }
              const scopeLabel = allOwnerFilter?.email ? ` (${allOwnerFilter.email})` : '';
              if (
                !(await glassConfirm({
                  title: t('cleanEmailsModalTitle'),
                  message: tr(lang, {
                    zh: `确定按当前条件永久清理邮件${scopeLabel}吗？此操作不可撤销。`,
                    'zh-TW': `確定依目前條件永久清理郵件${scopeLabel}嗎？`,
                    en: `Permanently delete emails matching these filters${scopeLabel}? This cannot be undone.`,
                    ja: `条件に一致するメール${scopeLabel}を完全削除しますか？`,
                    ko: `조건에 맞는 메일${scopeLabel}을 영구 삭제할까요?`,
                    de: `Passende E-Mails${scopeLabel} endgültig löschen?`,
                    fr: `Supprimer définitivement les e-mails correspondants${scopeLabel} ?`,
                    es: `¿Eliminar definitivamente los correos que coincidan${scopeLabel}?`
                  }),
                  danger: true
                }))
              ) {
                return;
              }
              if (cleanStartDate && cleanEndDate && cleanStartDate > cleanEndDate) {
                onNotify?.(
                  tr(lang, {
                    zh: '开始日期不能晚于结束日期',
                    'zh-TW': '開始日期不能晚於結束日期',
                    en: 'Start date cannot be after end date',
                    ja: '開始日は終了日以前に指定してください',
                    ko: '시작일은 종료일보다 늦을 수 없습니다',
                    de: 'Startdatum darf nicht nach dem Enddatum liegen',
                    fr: 'La date de début ne peut pas dépasser la date de fin',
                    es: 'La fecha inicial no puede ser posterior a la final'
                  }),
                  true
                );
                return;
              }
              setCleaning(true);
              try {
                const res = await api.adminCleanupEmails({
                  sender: cleanSender.trim() || undefined,
                  recipient: cleanRecipient.trim() || undefined,
                  subject: cleanSubject.trim() || undefined,
                  ownerUserId: allOwnerFilter?.id,
                  onlyDeleted: cleanOnlyDeleted,
                  startDate: cleanStartDate || undefined,
                  endDate: cleanEndDate || undefined,
                  matchMode: cleanMatchMode
                });
                onNotify?.(
                  res.hasMore
                    ? tr(lang, {
                        zh: `本批已清理 ${res.deleted} 封，仍有匹配邮件未清理完，请再次执行`,
                        'zh-TW': `本批已清理 ${res.deleted} 封，仍有符合條件的郵件未清理完，請再次執行`,
                        en: `Cleaned ${res.deleted} items; more matching emails remain — run cleanup again`,
                        ja: `${res.deleted}件を削除しました。該当メールが残っているため再実行してください`,
                        ko: `${res.deleted}건을 정리했습니다. 남은 메일이 있어 다시 실행해 주세요`,
                        de: `${res.deleted} bereinigt; weitere Treffer vorhanden — erneut ausführen`,
                        fr: `${res.deleted} supprimés ; d’autres e-mails correspondent encore`,
                        es: `Se limpiaron ${res.deleted} elementos; quedan más correos coincidentes`
                      })
                    : t('cleanedEmailsNotify', { count: res.deleted })
                );
                setCleanupModalOpen(false);
                onRefresh();
              } catch (err: unknown) {
                onNotify?.(getErrorMessage(err, t('operationFailed')), true);
              } finally {
                setCleaning(false);
              }
            }}
            className="liquid-sheet w-full max-w-[460px] rounded-[24px] p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline-soft)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <Eraser className="h-4 w-4 text-[var(--danger)]" />
                <span>{t('cleanEmailsModalTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => setCleanupModalOpen(false)}
                aria-label={t('close')}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="text"
              value={cleanSender}
              onChange={(e) => setCleanSender(e.target.value)}
              placeholder={t('cleanSenderPlaceholder')}
              className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
            />
            <input
              type="text"
              value={cleanRecipient}
              onChange={(e) => setCleanRecipient(e.target.value)}
              placeholder={t('cleanRecipientPlaceholder')}
              className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
            />
            <input
              type="text"
              value={cleanSubject}
              onChange={(e) => setCleanSubject(e.target.value)}
              placeholder={t('cleanSubjectPlaceholder')}
              className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
            />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--ink-muted)]">{t('cleanStartDateLabel')}</label>
                <GlassDatePicker
                  size="sm"
                  value={cleanStartDate}
                  onChange={setCleanStartDate}
                  ariaLabel={t('cleanStartDateLabel')}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--ink-muted)]">{t('cleanEndDateLabel')}</label>
                <GlassDatePicker
                  size="sm"
                  value={cleanEndDate}
                  onChange={setCleanEndDate}
                  ariaLabel={t('cleanEndDateLabel')}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="inline-flex rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-0.5">
                {(
                  [
                    { id: 'contains', label: t('cleanMatchContains') },
                    { id: 'prefix', label: t('cleanMatchPrefix') },
                    { id: 'eq', label: t('cleanMatchEq') }
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCleanMatchMode(m.id)}
                    className={`h-7 rounded-full px-2.5 text-[11px] transition cursor-pointer ${
                      cleanMatchMode === m.id
                        ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)]'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div
                onClick={() => setCleanOnlyDeleted((v) => !v)}
                className="inline-flex items-center gap-2 text-[11.5px] text-[var(--ink-secondary)] cursor-pointer select-none"
              >
                <GlassCheckbox
                  size="sm"
                  checked={cleanOnlyDeleted}
                  stopPropagation
                  onChange={setCleanOnlyDeleted}
                  ariaLabel={t('cleanOnlyDeletedLabel')}
                />
                <span>{t('cleanOnlyDeletedLabel')}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCleanupModalOpen(false)}
                className="liquid-pill h-9 rounded-full px-4 font-medium text-[var(--ink-secondary)] cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={cleaning}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--danger)] px-5 font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>{t('executeCleanupBtn')}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
