import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
  Loader2,
  Zap
} from 'lucide-react';
import type { AliasItem, MailboxFolder } from '@starry-mail/shared';
import { GlassCheckbox } from './GlassCheckbox.tsx';
import { GlassSelect } from './GlassSelect.tsx';
import { glassConfirm } from './GlassDialog.tsx';
import { asApiError } from '../lib/errors.ts';
import { useTurnstile } from '../hooks/useTurnstile.ts';
import { tr, useI18n, type MultiLangMap } from '../lib/i18n.tsx';

const ALIAS_COLORS: Array<{ id: string; hex: string; labelMap: MultiLangMap; badgeClass: string }> = [
  { id: '', hex: '', labelMap: { zh: '默认', 'zh-TW': '預設', en: 'Default', ja: '既定', ko: '기본', de: 'Standard', fr: 'Défaut', es: 'Por defecto' }, badgeClass: '' },
  { id: 'blue', hex: '#2563EB', labelMap: { zh: '蓝', 'zh-TW': '藍', en: 'Blue', ja: '青', ko: '파랑', de: 'Blau', fr: 'Bleu', es: 'Azul' }, badgeClass: 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-200 border-sky-500/25' },
  { id: 'violet', hex: '#7C3AED', labelMap: { zh: '紫', 'zh-TW': '紫', en: 'Violet', ja: '紫', ko: '보라', de: 'Violett', fr: 'Violet', es: 'Violeta' }, badgeClass: 'bg-violet-500/15 text-violet-700 dark:bg-violet-400/20 dark:text-violet-200 border-violet-500/25' },
  { id: 'emerald', hex: '#059669', labelMap: { zh: '绿', 'zh-TW': '綠', en: 'Green', ja: '緑', ko: '초록', de: 'Grün', fr: 'Vert', es: 'Verde' }, badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200 border-emerald-500/25' },
  { id: 'amber', hex: '#D97706', labelMap: { zh: '橙', 'zh-TW': '橙', en: 'Amber', ja: '橙', ko: '주황', de: 'Bernstein', fr: 'Ambre', es: 'Ámbar' }, badgeClass: 'bg-amber-500/15 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200 border-amber-500/25' },
  { id: 'rose', hex: '#E11D48', labelMap: { zh: '粉', 'zh-TW': '粉', en: 'Rose', ja: 'ピンク', ko: '분홍', de: 'Rosa', fr: 'Rose', es: 'Rosa' }, badgeClass: 'bg-rose-500/15 text-rose-700 dark:bg-rose-400/20 dark:text-rose-200 border-rose-500/25' },
  { id: 'cyan', hex: '#0891B2', labelMap: { zh: '青', 'zh-TW': '青', en: 'Cyan', ja: 'シアン', ko: '청록', de: 'Cyan', fr: 'Cyan', es: 'Cian' }, badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:bg-cyan-400/20 dark:text-cyan-200 border-cyan-500/25' }
];

function getAliasColorMeta(color?: string) {
  return ALIAS_COLORS.find((c) => c.id === (color || '')) || ALIAS_COLORS[0];
}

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
  onUpdateAliasMeta: (alias: AliasItem, patch: { label?: string; tag?: string; color?: string }) => void;
  onDeleteAlias: (alias: AliasItem) => void;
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
  onUpdateAliasMeta,
  onDeleteAlias,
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
    if (key === 'primary') {
      return tr(lang, {
        zh: '主邮箱',
        'zh-TW': '主信箱',
        en: 'Primary',
        ja: 'メイン',
        ko: '기본',
        de: 'Primär',
        fr: 'Principal',
        es: 'Principal'
      });
    }
    if (key === 'dev signup') {
      return tr(lang, {
        zh: '开发注册',
        'zh-TW': '開發註冊',
        en: 'Dev Signup',
        ja: '開発登録',
        ko: '개발 가입',
        de: 'Entwicklung',
        fr: 'Dev',
        es: 'Desarrollo'
      });
    }
    if (key === 'verify') {
      return tr(lang, {
        zh: '验证',
        'zh-TW': '驗證',
        en: 'Verify',
        ja: '認証',
        ko: '인증',
        de: 'Bestätigung',
        fr: 'Vérification',
        es: 'Verificación'
      });
    }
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
  const onMintAliasRef = useRef(onMintAlias);
  onMintAliasRef.current = onMintAlias;
  const [editingLabel, setEditingLabel] = useState('');
  const [editingTag, setEditingTag] = useState('');
  const [editingColor, setEditingColor] = useState('');
  const [activeTagFilter, setActiveTagFilter] = useState<string>('');
  const [menuState, setMenuState] = useState<{
    alias: AliasItem;
    top: number;
    left: number;
    flipTop: boolean;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchDeleting, setBatchDeleting] = useState(false);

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

  const formatAliasTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${min}`;
  };

  const sortedAliases = useMemo(
    () =>
      [...aliases].sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        const pinDiff = Number(b.pinnedOrder || 0) - Number(a.pinnedOrder || 0);
        if (pinDiff !== 0) return pinDiff;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }),
    [aliases]
  );

  const uniqueTags = useMemo(
    () => Array.from(new Set(sortedAliases.map((a) => (a.tag || '').trim()).filter(Boolean))),
    [sortedAliases]
  );

  const visibleAliases = useMemo(
    () =>
      sortedAliases.filter((a) => {
        if (activeTagFilter && (a.tag || '').trim() !== activeTagFilter) return false;
        const q = aliasFilter.trim().toLowerCase();
        if (!q) return true;
        return (
          a.address.toLowerCase().includes(q) ||
          a.label.toLowerCase().includes(q) ||
          (a.tag || '').toLowerCase().includes(q)
        );
      }),
    [sortedAliases, activeTagFilter, aliasFilter]
  );

  async function submitMintWithOptionalTurnstile(payload: { localPart?: string; domain: string; label?: string }) {
    if (minting) return;
    if (addVerifyOpen && turnstileSiteKey) {
      setPendingMintPayload(payload);
      return;
    }
    setMinting(true);
    try {
      await onMintAlias(payload);
      if (payload.localPart) {
        setPrefix('');
      }
    } catch (err: unknown) {
      const apiErr = asApiError(err);
      if ((apiErr.code === 'TURNSTILE_REQUIRED' || String(apiErr.message || '').includes('Turnstile')) && turnstileSiteKey) {
        setPendingMintPayload(payload);
        return;
      }
      // error toast handled by parent
    } finally {
      setMinting(false);
    }
  }

  const addTurnstile = useTurnstile({
    enabled: Boolean(pendingMintPayload && turnstileSiteKey),
    siteKey: turnstileSiteKey,
    isDark,
    lang,
    containerRef: addTurnstileRef,
    resetKey: pendingMintPayload ? `${pendingMintPayload.domain}:${pendingMintPayload.localPart || ''}` : '',
    onToken: async (token: string) => {
      const targetPayload = pendingMintPayload;
      if (!targetPayload) return;
      setMinting(true);
      try {
        await onMintAliasRef.current({ ...targetPayload, turnstileToken: token });
        setPendingMintPayload(null);
        if (targetPayload.localPart) {
          setPrefix('');
        }
      } catch {
        // error toast handled by parent; reset widget for retry
        addTurnstile.reset();
      } finally {
        setMinting(false);
      }
    }
  });

  function handleQuickMint(e?: FormEvent) {
    e?.preventDefault();
    void submitMintWithOptionalTurnstile({
      localPart: prefix.trim() || undefined,
      domain: effectiveDomain
    });
  }

  function handleRandomMint() {
    void submitMintWithOptionalTurnstile({ domain: effectiveDomain });
  }

  useEffect(() => {
    if (!pendingMintPayload) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPendingMintPayload(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [pendingMintPayload]);

  const deletableAliases = visibleAliases.filter((a) => !a.isPrimary);

  async function handleBatchDelete() {
    const targets = deletableAliases.filter((a) => selectedIds.includes(a.id));
    if (!targets.length || batchDeleting) return;
    const confirmed = await glassConfirm({
      title: t('delete'),
      message: tr(lang, {
        zh: `确定删除选中的 ${targets.length} 个副邮箱吗？关联邮件仍保留在全部/回收站规则中或随归属清理。`,
        'zh-TW': `確定刪除選取的 ${targets.length} 個副信箱嗎？`,
        en: `Delete ${targets.length} selected aliases?`,
        ja: `選択した ${targets.length} 件のエイリアスを削除しますか？`,
        ko: `선택한 ${targets.length}개의 별칭을 삭제할까요?`,
        de: `${targets.length} ausgewählte Aliase löschen?`,
        fr: `Supprimer ${targets.length} alias sélectionnés ?`,
        es: `¿Eliminar ${targets.length} alias seleccionados?`
      }),
      danger: true
    });
    if (!confirmed) return;
    setBatchDeleting(true);
    setSelectedIds([]);
    setBatchMode(false);
    try {
      await Promise.all(targets.map((alias) => onDeleteAlias(alias)));
    } finally {
      setBatchDeleting(false);
    }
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
          {canDeleteAlias && deletableAliases.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBatchMode((v) => !v);
                setSelectedIds([]);
              }}
              className={`text-[11px] font-medium cursor-pointer ${
                batchMode ? 'text-[var(--danger)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {batchMode ? t('cancel') : tr(lang, { zh: '批量', 'zh-TW': '批次', en: 'Batch', ja: '一括', ko: '일괄', de: 'Stapel', fr: 'Lot', es: 'Lote' })}
            </button>
          )}
          {activeAliasId !== null && (
            <button
              type="button"
              onClick={() => onSelectView('unified', null)}
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {t('resetFilter')}
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Quick-Mint Capsule */}
      <div className="px-3.5 pb-3">
        {canMintAlias && (
        <form onSubmit={handleQuickMint} className="relative flex items-center gap-1.5">
          <div className="flex h-9 min-w-0 flex-1 items-center gap-0.5 rounded-full border border-[var(--glass-border)] bg-[var(--surface-input)] pl-3 pr-1 focus-within:border-[var(--accent)]">
            <input
              id="mint-alias-prefix"
              name="mintAliasPrefix"
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder={t('prefixPlaceholder')}
              className="h-full min-w-[58px] flex-1 bg-transparent py-0 text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
            />
            <GlassSelect
              value={effectiveDomain}
              onChange={(val) => setSelectedDomain(val)}
              variant="chip"
              align="right"
              minMenuWidth={200}
              ariaLabel={t('selectMintDomain')}
              className="shrink-0 whitespace-nowrap !gap-1 !px-1.5"
              options={domains.map((d) => ({ value: d, label: `@${d}` }))}
            />
          </div>

          <button
            type="button"
            disabled={minting}
            onClick={handleRandomMint}
            aria-label={t('quickRandomMintTitle')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-[0_6px_16px_-4px_rgba(0,122,255,0.45)] transition-all duration-100 hover:brightness-110 active:scale-90 disabled:opacity-60 cursor-pointer"
          >
            {minting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
          </button>
        </form>
        )}

        {batchMode && deletableAliases.length > 0 && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-2xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-2.5 py-2 text-[11px]">
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === deletableAliases.length ? [] : deletableAliases.map((a) => a.id)
                )
              }
              className="liquid-pill inline-flex h-7 items-center rounded-full px-3 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--glass-hover)] cursor-pointer"
            >
              {selectedIds.length === deletableAliases.length ? t('unselectAll') : t('selectAll')}
            </button>
            <button
              type="button"
              disabled={!selectedIds.length || batchDeleting}
              onClick={() => void handleBatchDelete()}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-3 text-[11px] font-semibold text-[var(--danger)] transition-opacity hover:brightness-95 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              <span>{t('delete')} ({selectedIds.length})</span>
            </button>
          </div>
        )}

        {aliases.length >= 4 && (
          <div className="mt-2 flex h-8 items-center gap-1.5 rounded-full border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
            <input
              id="search-aliases"
              name="searchAliases"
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

        {uniqueTags.length > 0 && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveTagFilter('')}
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold transition cursor-pointer ${
                !activeTagFilter
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--surface-chip)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {tr(lang, { zh: '全部', 'zh-TW': '全部', en: 'All', ja: 'すべて', ko: '전체', de: 'Alle', fr: 'Tout', es: 'Todo' })}
            </button>
            {uniqueTags.map((tagName) => {
              const sample = sortedAliases.find((a) => (a.tag || '').trim() === tagName);
              const colorMeta = getAliasColorMeta(sample?.color);
              const isAct = activeTagFilter === tagName;
              return (
                <button
                  key={tagName}
                  type="button"
                  onClick={() => setActiveTagFilter(isAct ? '' : tagName)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition cursor-pointer ${
                    isAct
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : colorMeta.badgeClass || 'border-transparent bg-[var(--surface-chip)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {colorMeta.hex && (
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: colorMeta.hex }} />
                  )}
                  <span>{tagName}</span>
                </button>
              );
            })}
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

        {visibleAliases.map((alias, idx) => {
          const isSelected = activeAliasId === alias.id && activeFolder === 'unified';
          const isMuted = alias.status === 'muted';
          const isEditing = editingId === alias.id;
          const isMenuOpen = menuState?.alias.id === alias.id;

          return (
            <div
              key={alias.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (batchMode) {
                  if (!alias.isPrimary) {
                    setSelectedIds((prev) =>
                      prev.includes(alias.id) ? prev.filter((id) => id !== alias.id) : [...prev, alias.id]
                    );
                  }
                  return;
                }
                onSelectView('unified', isSelected ? null : alias.id);
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (batchMode) {
                    if (!alias.isPrimary) {
                      setSelectedIds((prev) =>
                        prev.includes(alias.id) ? prev.filter((id) => id !== alias.id) : [...prev, alias.id]
                      );
                    }
                    return;
                  }
                  onSelectView('unified', isSelected ? null : alias.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                openActionMenu(alias, e.clientX + 176, e.clientY, e.clientY);
              }}
              className={`group relative rounded-2xl px-3 py-2.5 transition cursor-pointer ${
                batchMode && !alias.isPrimary && selectedIds.includes(alias.id)
                  ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/40'
                  : isSelected
                  ? 'bg-[var(--glass-selected)] shadow-[0_6px_20px_-6px_rgba(0,122,255,0.20)]'
                  : isMenuOpen
                  ? 'bg-[var(--glass-hover)]'
                  : 'hover:bg-[var(--glass-hover)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  {batchMode && !alias.isPrimary ? (
                    <GlassCheckbox
                      size="sm"
                      checked={selectedIds.includes(alias.id)}
                      stopPropagation
                      ariaLabel={alias.address}
                      onChange={(checked) => {
                        setSelectedIds((prev) =>
                          checked ? (prev.includes(alias.id) ? prev : [...prev, alias.id]) : prev.filter((id) => id !== alias.id)
                        );
                      }}
                    />
                  ) : (
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isMuted
                          ? 'bg-[var(--amber)]'
                          : alias.color && getAliasColorMeta(alias.color).hex
                          ? ''
                          : isSelected
                          ? 'bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]'
                          : 'bg-[var(--ink-muted)] opacity-35'
                      }`}
                      style={
                        !isMuted && alias.color && getAliasColorMeta(alias.color).hex
                          ? { backgroundColor: getAliasColorMeta(alias.color).hex }
                          : undefined
                      }
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`flex items-start gap-1.5 text-[12.5px] leading-snug ${
                        isSelected ? 'font-semibold text-[var(--ink)]' : 'font-medium text-[var(--ink)]'
                      } ${isMuted ? 'line-through opacity-55' : ''}`}
                      aria-label={alias.address}
                    >
                      <span className="shrink-0 tabular-nums text-[11px] font-semibold text-[var(--ink-muted)] mt-0.5">
                        {idx + 1}.
                      </span>
                      <span className="break-all">{alias.address}</span>
                    </div>
                    {!isEditing && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[var(--ink-muted)]">
                        <span>{alias.label ? formatAliasLabel(alias.label) : tr(lang, { zh: '副邮箱', 'zh-TW': '副信箱', en: 'Secondary', ja: 'サブ', ko: '보조', de: 'Sekundär', fr: 'Secondaire', es: 'Secundario' })}</span>
                        {alias.tag && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-[9.5px] font-semibold leading-tight ${
                              getAliasColorMeta(alias.color).badgeClass || 'border-[var(--hairline-soft)] bg-[var(--surface-chip)] text-[var(--ink-secondary)]'
                            }`}
                          >
                            {alias.tag}
                          </span>
                        )}
                        {alias.createdAt && <span>· {formatAliasTime(alias.createdAt)}</span>}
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
                    onUpdateAliasMeta(alias, {
                      label: editingLabel,
                      tag: editingTag.trim(),
                      color: editingColor
                    });
                    setEditingId(null);
                  }}
                  className="mt-2 space-y-1.5 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] p-2"
                >
                  <div className="flex gap-1">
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
                      className="h-7 min-w-0 flex-1 rounded-lg border border-[var(--hairline)] bg-transparent px-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      className="h-7 shrink-0 rounded-lg bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      {t('confirm')}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={editingTag}
                      onChange={(e) => setEditingTag(e.target.value)}
                      maxLength={20}
                      placeholder={tr(lang, { zh: '分组标签（如 工作 / 金融）', 'zh-TW': '分組標籤（如 工作 / 金融）', en: 'Group tag (e.g. Work)', ja: 'タグ（例: 仕事）', ko: '그룹 태그 (예: 업무)', de: 'Gruppe (z. B. Arbeit)', fr: 'Étiquette (ex. Pro)', es: 'Etiqueta (ej. Trabajo)' })}
                      className="h-6 min-w-0 flex-1 rounded-lg border border-[var(--hairline)] bg-transparent px-2 text-[11px] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                    />
                    <div className="flex shrink-0 items-center gap-1">
                      {ALIAS_COLORS.map((c) => (
                        <button
                          key={c.id || 'default'}
                          type="button"
                          title={tr(lang, c.labelMap)}
                          onClick={() => setEditingColor(c.id)}
                          className={`h-4 w-4 rounded-full border transition cursor-pointer ${
                            editingColor === c.id ? 'scale-115 ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-transparent' : 'opacity-75 hover:opacity-100'
                          } ${!c.hex ? 'border-[var(--ink-muted)] bg-[var(--surface-chip)]' : 'border-transparent'}`}
                          style={c.hex ? { backgroundColor: c.hex } : undefined}
                        />
                      ))}
                    </div>
                  </div>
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
            <div
              role="menu"
              onKeyDown={(e) => {
                const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
                const curIdx = items.indexOf(document.activeElement as HTMLButtonElement);
                if (e.key === 'ArrowDown' && items.length > 0) {
                  e.preventDefault();
                  items[(curIdx + 1) % items.length]?.focus();
                } else if (e.key === 'ArrowUp' && items.length > 0) {
                  e.preventDefault();
                  items[(curIdx - 1 + items.length) % items.length]?.focus();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setMenuState(null);
                }
              }}
              className="liquid-sheet animate-menu-in rounded-2xl p-1.5 shadow-2xl space-y-0.5 text-xs"
            >
              <button
                type="button"
                role="menuitem"
                autoFocus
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
                role="menuitem"
                onClick={() => {
                  setEditingId(menuState.alias.id);
                  setEditingLabel(menuState.alias.label || '');
                  setEditingTag(menuState.alias.tag || '');
                  setEditingColor(menuState.alias.color || '');
                  setMenuState(null);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <span>{tr(lang, { zh: '编辑备注与分组', 'zh-TW': '編輯備註與分組', en: 'Edit label & tag', ja: 'メモとタグを編集', ko: '메모 및 태그 편집', de: 'Label & Tag bearbeiten', fr: 'Modifier libellé & tag', es: 'Editar nota y etiqueta' })}</span>
              </button>

              <button
                type="button"
                role="menuitem"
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
                role="menuitem"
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
                  role="menuitem"
                  onClick={async () => {
                    const target = menuState.alias;
                    setMenuState(null);
                    const confirmed = await glassConfirm({
                      title: t('deleteAlias'),
                      message: `${t('delete')}「${target.address}」?`,
                      danger: true
                    });
                    if (confirmed) {
                      onDeleteAlias(target);
                    }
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
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('completeTurnstileTitle')}
            onClick={() => setPendingMintPayload(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4 backdrop-blur-sm"
          >
            <div onClick={(e) => e.stopPropagation()} className="liquid-pod w-full max-w-sm rounded-[24px] p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--ink)]">{t('completeTurnstileTitle')}</h4>
                  <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{t('completeTurnstileDesc')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingMintPayload(null)}
                  aria-label={t('close')}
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
