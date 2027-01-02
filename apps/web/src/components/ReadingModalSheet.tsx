import { useEffect, useMemo, useRef, useState } from 'react';
import { sanitizeMailHtml } from '../lib/sanitize.ts';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileDown,
  Forward,
  Languages,
  Loader2,
  Paperclip,
  PenLine,
  RefreshCw,
  Reply,
  RotateCcw,
  ShieldAlert,
  Star,
  Trash2,
  X
} from 'lucide-react';
import type { EmailRecord, EmailTranslation } from '@starry-mail/shared';
import { api } from '../lib/api.ts';
import { formatBytes, formatFullDateTime } from '../lib/format.ts';
import { tr, useI18n, type AppLang } from '../lib/i18n.tsx';
import { glassConfirm } from './GlassDialog.tsx';
import { GlassSelect } from './GlassSelect.tsx';
import { SenderAvatar } from './SenderAvatar.tsx';
import { ShadowHtml } from './ShadowHtml.tsx';

function toApiTargetCode(lang: AppLang): string {
  return lang === 'zh' ? 'zh-CN' : lang;
}

function needsTranslationForTarget(email: EmailRecord, targetLang: AppLang): boolean {
  const sample = `${email.subject} ${email.textBody || email.snippet || ''}`.trim();
  if (!sample) return false;
  const cjk = (sample.match(/[\u4e00-\u9fff]/g) || []).length;
  const kana = (sample.match(/[\u3040-\u30ff]/g) || []).length;
  const hangul = (sample.match(/[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/g) || []).length;
  const cyrillic = (sample.match(/[\u0400-\u04ff]/g) || []).length;
  const arabic = (sample.match(/[\u0600-\u06ff]/g) || []).length;
  const thai = (sample.match(/[\u0e00-\u0e7f]/g) || []).length;
  const latin = (sample.match(/[A-Za-z\u00c0-\u024f]/g) || []).length;

  let detected = 'auto';
  if (kana >= 1) detected = 'ja';
  else if (hangul >= 1) detected = 'ko';
  else if (cyrillic >= 3) detected = 'ru';
  else if (arabic >= 3) detected = 'ar';
  else if (thai >= 3) detected = 'th';
  else if (cjk >= 2 && (latin === 0 || cjk / (cjk + latin) >= 0.25)) detected = 'zh-CN';
  else if (latin >= 4) {
    const deScore =
      (sample.match(/[äöüßÄÖÜ]/g) || []).length * 3 +
      (sample.match(/\b(der|die|das|und|ist|ihr|ihre|bitte|hallo|bestätigung|minuten|gültig|nicht)\b/gi) || [])
        .length *
        2;
    const frScore =
      (sample.match(/[çàâêîôûéèëïùÇÀÂÊÎÔÛÉÈËÏÙœ]/g) || []).length * 2 +
      (sample.match(/\b(bonjour|merci|votre|vous|veuillez|pour|avec|est|adresse|vérification|compte)\b/gi) || [])
        .length *
        2;
    const esScore =
      (sample.match(/[ñ¿¡áíóúÑÁÍÓÚ]/g) || []).length * 2 +
      (sample.match(/\b(hola|gracias|código|verificación|su|sus|para|con|minutos|correo|caduca)\b/gi) || [])
        .length *
        2;
    const enScore =
      (
        sample.match(
          /\b(the|and|is|are|you|your|please|verify|verification|welcome|hello|hi|login|account|expires|minutes|enter|with|this|that|confirm|session)\b/gi
        ) || []
      ).length * 2;
    const best = [
      { lang: 'de', score: deScore },
      { lang: 'fr', score: frScore },
      { lang: 'es', score: esScore },
      { lang: 'en', score: enScore }
    ].sort((a, b) => b.score - a.score)[0];
    if (best.score >= 2) detected = best.lang;
    else if (/^[A-Za-z0-9\s.,!?;:'"()\-_/@#&+=\[\]{}]+$/.test(sample) && latin >= 10) detected = 'en';
  } else {
    return false;
  }

  const targetCode = toApiTargetCode(targetLang);
  if ((targetCode === 'zh-CN' || targetCode === 'zh-TW') && detected === 'zh-CN') return false;
  return detected !== targetCode;
}

type ReadingLanguageMode = 'bilingual' | 'zh' | 'original';

interface CachedAttachmentPreview {
  url: string;
  kind: 'image' | 'pdf' | 'text';
  text?: string;
  isValidPdf?: boolean;
}

const MAX_CACHED_PREVIEWS = 24;
const PREFETCH_MAX_BYTES = 2 * 1024 * 1024;
const attachmentPreviewCache = new Map<string, CachedAttachmentPreview>();
const attachmentInFlight = new Map<string, Promise<CachedAttachmentPreview>>();
const attachmentProgressMap = new Map<string, number>();
let previewCacheEpoch = 0;

export function clearAttachmentPreviewCache(): void {
  previewCacheEpoch += 1;
  for (const entry of attachmentPreviewCache.values()) {
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      // ignore
    }
  }
  attachmentPreviewCache.clear();
  attachmentInFlight.clear();
  attachmentProgressMap.clear();
}

function classifyPreviewableAttachment(att: { filename: string; mimeType: string }): 'image' | 'pdf' | 'text' | null {
  const mime = (att.mimeType || '').split(';')[0].trim().toLowerCase();
  const safeRasterImages = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/bmp'
  ]);
  if (safeRasterImages.has(mime)) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'text/plain' || mime === 'text/csv' || mime === 'text/markdown') return 'text';
  return null;
}

function setCachedPreview(key: string, entry: CachedAttachmentPreview): void {
  if (attachmentPreviewCache.has(key)) {
    attachmentPreviewCache.delete(key);
  }
  attachmentPreviewCache.set(key, entry);
  while (attachmentPreviewCache.size > MAX_CACHED_PREVIEWS) {
    const oldestKey = attachmentPreviewCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = attachmentPreviewCache.get(oldestKey);
    if (oldest) URL.revokeObjectURL(oldest.url);
    attachmentPreviewCache.delete(oldestKey);
  }
}

function loadAttachmentPreview(
  key: string,
  emailId: number,
  attId: string,
  kind: 'image' | 'pdf' | 'text',
  onProgress?: (percent: number) => void
): Promise<CachedAttachmentPreview> {
  const existing = attachmentPreviewCache.get(key);
  if (existing) return Promise.resolve(existing);
  const inflight = attachmentInFlight.get(key);
  if (inflight) return inflight;

  const epoch = previewCacheEpoch;
  const task = api
    .fetchEmailAttachment(emailId, attId, (pct) => {
      if (epoch !== previewCacheEpoch) return;
      attachmentProgressMap.set(key, pct);
      onProgress?.(pct);
    })
    .then(async ({ url, blob }) => {
      if (epoch !== previewCacheEpoch) {
        URL.revokeObjectURL(url);
        throw new Error('Preview cancelled due to account switch');
      }
      if (kind === 'text') {
        const text = await blob.text().catch(() => '');
        if (epoch !== previewCacheEpoch) {
          URL.revokeObjectURL(url);
          throw new Error('Preview cancelled due to account switch');
        }
        const entry: CachedAttachmentPreview = { url, kind: 'text', text: text.slice(0, 50000) };
        setCachedPreview(key, entry);
        return entry;
      }
      if (kind === 'pdf') {
        const headerBytes = new Uint8Array(await blob.slice(0, 5).arrayBuffer().catch(() => new ArrayBuffer(0)));
        const header = String.fromCharCode(...headerBytes);
        if (epoch !== previewCacheEpoch) {
          URL.revokeObjectURL(url);
          throw new Error('Preview cancelled due to account switch');
        }
        const entry: CachedAttachmentPreview = { url, kind: 'pdf', isValidPdf: header === '%PDF-' };
        setCachedPreview(key, entry);
        return entry;
      }
      if (kind === 'image') {
        // Pre-decode image pixels off the click path so preview paints instantly
        const img = new Image();
        img.src = url;
        void img.decode?.().catch(() => {});
      }
      const entry: CachedAttachmentPreview = { url, kind };
      setCachedPreview(key, entry);
      return entry;
    })
    .finally(() => {
      if (attachmentInFlight.get(key) === task) {
        attachmentInFlight.delete(key);
        attachmentProgressMap.delete(key);
      }
    });

  attachmentInFlight.set(key, task);
  return task;
}

export function prefetchEmailAttachments(email: EmailRecord): void {
  if (!email.attachments?.length) return;
  for (const att of email.attachments) {
    if (!att.downloadable || !att.id) continue;
    if (att.size > PREFETCH_MAX_BYTES) continue;
    const kind = classifyPreviewableAttachment(att);
    if (!kind) continue;
    const key = `${email.id}:${att.id}`;
    if (attachmentPreviewCache.has(key) || attachmentInFlight.has(key)) continue;
    void loadAttachmentPreview(key, email.id, att.id, kind).catch(() => {});
  }
}

interface ReadingModalSheetProps {
  email: EmailRecord;
  thread: EmailRecord[];
  isDark: boolean;
  autoTranslateEnabled: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onToggleStar: (email: EmailRecord) => void;
  onTrash: (id: number) => void;
  onRestore: (id: number) => void;
  onPermanentDelete: (id: number) => void;
  onMarkSpam?: (id: number, isSpam: boolean) => void;
  onOpenCompose: (mode: 'new' | 'reply' | 'forward' | 'draft', target?: EmailRecord) => void;
  onCopyOtp: (code: string) => void;
  onTranslationUpdated?: (emailId: number, translation: EmailTranslation) => void;
  onNotify?: (msg: string, isError?: boolean) => void;
  canSend?: boolean;
  canTrash?: boolean;
  canPermanentDelete?: boolean;
  canTranslate?: boolean;
  userId?: number;
}

export function ReadingModalSheet({
  email,
  thread,
  isDark,
  autoTranslateEnabled,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onToggleStar,
  onTrash,
  onRestore,
  onPermanentDelete,
  onMarkSpam,
  onOpenCompose,
  onCopyOtp,
  onTranslationUpdated,
  onNotify,
  canSend = true,
  canTrash = true,
  canPermanentDelete = true,
  canTranslate = true,
  userId
}: ReadingModalSheetProps) {
  const { lang, t } = useI18n();
  const blockImagesStorageKey = userId ? `starrymail.blockExternalImages.${userId}` : 'starrymail.blockExternalImages';
  const [blockExternalImages, setBlockExternalImages] = useState(
    () => localStorage.getItem(blockImagesStorageKey) === 'true'
  );
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [langMode, setLangMode] = useState<ReadingLanguageMode>('original');
  const [translating, setTranslating] = useState(false);
  const [translationsById, setTranslationsById] = useState<Record<number, EmailTranslation>>({});
  const [openPreviewKeys, setOpenPreviewKeys] = useState<Record<string, boolean>>({});
  const [loadingPreviewKeys, setLoadingPreviewKeys] = useState<Record<string, boolean>>({});
  const [previewErrors, setPreviewErrors] = useState<Record<string, string>>({});
  const [, setPreviewTick] = useState(0);
  const [bodyHeightPx, setBodyHeightPx] = useState<number | null>(null);
  const [resizingCard, setResizingCard] = useState(false);
  const cleanupCardDragRef = useRef<(() => void) | null>(null);
  const translateSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      translateSeqRef.current += 1;
      cleanupCardDragRef.current?.();
      cleanupCardDragRef.current = null;
    };
  }, []);

  useEffect(() => {
    translateSeqRef.current += 1;
    setTranslating(false);
    setOpenPreviewKeys({});
    setLoadingPreviewKeys({});
    setPreviewErrors({});
    setCopiedOtp(false);
    setBodyHeightPx(null);
  }, [email.id]);

  useEffect(() => {
    setBlockExternalImages(localStorage.getItem(blockImagesStorageKey) === 'true');
  }, [email.id, blockImagesStorageKey]);

  const targetCode = toApiTargetCode(lang);
  const rawTranslation = translationsById[email.id] || email.translation || null;
  const activeTranslation =
    rawTranslation && rawTranslation.targetLang === targetCode ? rawTranslation : null;
  const isForeignForTarget = useMemo(() => needsTranslationForTarget(email, lang), [email, lang]);

  useEffect(() => {
    setTranslationsById((prev) => {
      const next = { ...prev };
      if (email.translation && (!next[email.id] || next[email.id].targetLang !== targetCode)) {
        next[email.id] = email.translation;
      }
      for (const item of thread) {
        if (item.translation && (!next[item.id] || next[item.id].targetLang !== targetCode)) {
          next[item.id] = item.translation;
        }
      }
      return next;
    });
  }, [email, thread, targetCode]);

  useEffect(() => {
    let cancelled = false;
    const rawCached = translationsById[email.id] || email.translation;
    const cachedMatchesLang = rawCached && rawCached.targetLang === targetCode;

    if (cachedMatchesLang) {
      setLangMode(autoTranslateEnabled ? 'bilingual' : 'original');
      return;
    }

    if (!canTranslate || !autoTranslateEnabled || email.isDraft || !needsTranslationForTarget(email, lang)) {
      setLangMode('original');
      return;
    }

    setTranslating(true);
    void api
      .translateEmail(email.id, false, lang)
      .then((res) => {
        if (cancelled) return;
        if (!res.skipped && res.translation) {
          setTranslationsById((prev) => ({ ...prev, [email.id]: res.translation! }));
          onTranslationUpdated?.(email.id, res.translation);
          setLangMode('bilingual');
        }
      })
      .catch(() => {
        // Keep original view quietly if auto-translate is temporarily unavailable
      })
      .finally(() => {
        if (!cancelled) setTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [email.id, autoTranslateEnabled, canTranslate, lang, targetCode]);

  async function handleManualTranslate(force = false) {
    if (translating) return;
    const seq = ++translateSeqRef.current;
    setTranslating(true);
    try {
      const res = await api.translateEmail(email.id, force, lang);
      if (seq !== translateSeqRef.current) return;
      if (res.translation) {
        setTranslationsById((prev) => ({ ...prev, [email.id]: res.translation! }));
        onTranslationUpdated?.(email.id, res.translation);
        setLangMode('bilingual');
      } else {
        onNotify?.(t('alreadyChineseNotify'));
      }
    } catch (err: any) {
      if (seq !== translateSeqRef.current) return;
      onNotify?.(err?.message || t('translateFailedNotify'), true);
    } finally {
      if (seq === translateSeqRef.current) {
        setTranslating(false);
      }
    }
  }

  const isTrash = Boolean(email.deletedAt);
  const conversationList = thread.length > 1 ? thread : [email];
  const previewableSignature = conversationList
    .flatMap((msg) =>
      msg.attachments
        .filter((att) => att.downloadable && att.id && att.size <= PREFETCH_MAX_BYTES && classifyPreviewableAttachment(att))
        .map((att) => `${msg.id}:${att.id}`)
    )
    .join(',');

  // Silently prefetch small previewable attachments (including after getEmailDetail hydrates)
  useEffect(() => {
    if (!previewableSignature) return;
    let cancelled = false;
    for (const msg of conversationList) {
      for (const att of msg.attachments) {
        if (!att.downloadable || !att.id || att.size > PREFETCH_MAX_BYTES) continue;
        const kind = classifyPreviewableAttachment(att);
        if (!kind) continue;
        const key = `${msg.id}:${att.id}`;
        if (attachmentPreviewCache.has(key)) continue;
        void loadAttachmentPreview(key, msg.id, att.id, kind, () => {
          if (!cancelled) setPreviewTick((n) => n + 1);
        })
          .then(() => {
            if (!cancelled) setPreviewTick((n) => n + 1);
          })
          .catch(() => {});
      }
    }
    return () => {
      cancelled = true;
    };
  }, [previewableSignature]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 lg:p-6">
      {/* Spacious Luminous Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/35 backdrop-blur-md transition-opacity"
      />

      {/* Spacious Centered VisionOS Reading Studio */}
      <section className="liquid-sheet animate-sheet-in relative z-10 flex h-full w-full max-w-[1180px] sm:h-[calc(100vh-32px)] lg:h-[calc(100vh-44px)] flex-col overflow-hidden rounded-[22px] sm:rounded-[26px] shadow-2xl">
        {/* Clean Non-Wrapping Header Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--hairline-soft)] px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('closeSheetTitle')}
              className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5 shrink-0" />
              <span>{t('close')}</span>
            </button>

            <div className="mx-1 flex shrink-0 items-center gap-1 border-r border-[var(--hairline-soft)] pr-2">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={onPrev}
                aria-label={t('prevEmail')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={!hasNext}
                onClick={onNext}
                aria-label={t('nextEmail')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>

            {isTrash ? (
              <>
                {onMarkSpam && !email.isDraft && (
                  <button
                    type="button"
                    onClick={() => onMarkSpam(email.id, !email.isSpam)}
                    aria-label={email.isSpam ? t('notSpamBtn') : t('markSpamBtn')}
                    className={`liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium cursor-pointer ${
                      email.isSpam
                        ? 'text-[var(--emerald)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--amber)]'
                    }`}
                  >
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden lg:inline">{email.isSpam ? t('notSpamBtn') : t('markSpamBtn')}</span>
                  </button>
                )}
                {canTrash && (
                  <button
                    type="button"
                    onClick={() => onRestore(email.id)}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('restoreEmailBtn')}</span>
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
                        onPermanentDelete(email.id);
                      }
                    }}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--danger-soft)] px-3.5 text-xs font-semibold text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('permanentDelete')}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onToggleStar(email)}
                  aria-label={t('starAction')}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                >
                  <Star className={`h-4 w-4 ${email.isStarred ? 'fill-amber-400 text-amber-500' : ''}`} />
                </button>
                {canSend && email.isDraft && (
                  <button
                    type="button"
                    onClick={() => onOpenCompose('draft', email)}
                    aria-label={t('editDraftTitle')}
                    className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <PenLine className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('editDraftTitle')}</span>
                  </button>
                )}
                {canSend && !email.isDraft && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenCompose('reply', email)}
                      aria-label={t('replyWindowTitle')}
                      className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Reply className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden md:inline">{t('replyWindowTitle')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenCompose('forward', email)}
                      aria-label={t('forwardTitle')}
                      className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Forward className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden md:inline">{t('forwardTitle')}</span>
                    </button>
                  </>
                )}
                {onMarkSpam && !email.isDraft && (
                  <button
                    type="button"
                    onClick={() => onMarkSpam(email.id, !email.isSpam)}
                    aria-label={email.isSpam ? t('notSpamBtn') : t('markSpamBtn')}
                    className={`liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium cursor-pointer ${
                      email.isSpam
                        ? 'text-[var(--emerald)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--amber)]'
                    }`}
                  >
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden lg:inline">{email.isSpam ? t('notSpamBtn') : t('markSpamBtn')}</span>
                  </button>
                )}
                {canTrash && (
                  <button
                    type="button"
                    onClick={() => onTrash(email.id)}
                    aria-label={t('moveToTrashTitle')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeTranslation ? (
              <div className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--glass-border)] bg-[var(--surface-chip)] p-0.5">
                {(
                  [
                    { id: 'bilingual', label: t('modeBilingual') },
                    { id: 'zh', label: t('modeTranslated') },
                    { id: 'original', label: t('modeOriginal') }
                  ] as const
                ).map((modeOption) => (
                  <button
                    key={modeOption.id}
                    type="button"
                    onClick={() => setLangMode(modeOption.id)}
                    className={`h-7 whitespace-nowrap rounded-full px-3 text-[11px] transition cursor-pointer ${
                      langMode === modeOption.id
                        ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-xs'
                        : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {modeOption.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={translating}
                  onClick={() => void handleManualTranslate(true)}
                  aria-label={t('retranslate')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${translating ? 'animate-spin' : ''}`} />
                </button>
              </div>
            ) : (
              canTranslate && (isForeignForTarget || !email.isDraft) && (
                <button
                  type="button"
                  disabled={translating}
                  onClick={() => void handleManualTranslate(true)}
                  className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer disabled:opacity-60"
                >
                  {translating ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                  ) : (
                    <Languages className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                  )}
                  <span>{translating ? t('translating') : t('bilingualTranslate')}</span>
                </button>
              )
            )}

            {email.otpCode && (
              <button
                type="button"
                onClick={() => {
                  onCopyOtp(email.otpCode!);
                  setCopiedOtp(true);
                  window.setTimeout(() => setCopiedOtp(false), 1200);
                }}
                className="tabular-nums inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 font-mono text-xs font-semibold text-[var(--accent)] cursor-pointer"
              >
                {copiedOtp ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
                <span>{t('otpChip', { code: email.otpCode })}</span>
              </button>
            )}

            <GlassSelect
              value=""
              placeholder={tr(lang, { zh: '导出', 'zh-TW': '匯出', en: 'Export', ja: '書き出し', ko: '내보내기', de: 'Export', fr: 'Exporter', es: 'Exportar' })}
              onChange={(fmt) => {
                if (!fmt) return;
                const escapeHtml = (s: string) =>
                  s
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#39;');
                const safeTitle = (email.subject || `email-${email.id}`).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);
                const fromDisplay = email.fromName ? `${email.fromName} <${email.fromAddress}>` : email.fromAddress;
                const metaHtml = `<div style="font-family:sans-serif;font-size:13px;color:#334155;border-bottom:1px solid #cbd5e1;padding-bottom:12px;margin-bottom:16px;">
                  <h2 style="margin:0 0 8px;color:#0f172a;font-size:18px;">${escapeHtml(email.subject || t('noSubject'))}</h2>
                  <div><strong>From:</strong> ${escapeHtml(fromDisplay)}</div>
                  <div><strong>Date:</strong> ${escapeHtml(formatFullDateTime(email.createdAt, lang))}</div>
                </div>`;
                const buildExportBodyHtml = (forOfflineWord: boolean) => {
                  if (!email.htmlBody) {
                    return `<pre style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(email.textBody || email.snippet || '')}</pre>`;
                  }
                  const sanitized = sanitizeMailHtml(email.htmlBody);
                  const doc = new DOMParser().parseFromString(sanitized, 'text/html');
                  doc.querySelectorAll('img').forEach((img) => {
                    const src = (img.getAttribute('src') || '').trim();
                    const isProxy = src.startsWith('/api/proxy/image?');
                    const isRemote = /^(https?:)?\/\//i.test(src) || isProxy;
                    if (blockExternalImages && isRemote) {
                      const placeholder = doc.createElement('span');
                      placeholder.setAttribute('style', 'color:#64748b;font-size:12px;');
                      placeholder.textContent = tr(lang, {
                        zh: '[已拦截外链图片]',
                        'zh-TW': '[已攔截外連圖片]',
                        en: '[External image blocked]',
                        ja: '[外部画像をブロック]',
                        ko: '[외부 이미지 차단됨]',
                        de: '[Externes Bild blockiert]',
                        fr: '[Image externe bloquée]',
                        es: '[Imagen externa bloqueada]'
                      });
                      img.replaceWith(placeholder);
                      return;
                    }
                    if (forOfflineWord && isProxy) {
                      try {
                        const qs = src.split('?')[1] || '';
                        const orig = new URLSearchParams(qs).get('url');
                        if (orig && /^https?:\/\//i.test(orig)) {
                          img.setAttribute('src', orig);
                        }
                      } catch {
                        // ignore malformed proxy query
                      }
                    } else if (!forOfflineWord && /^(https?:)?\/\//i.test(src)) {
                      // PDF export runs under app CSP (img-src 'self' data: blob:); drop unproxied remote images
                      img.remove();
                    }
                  });
                  doc.querySelectorAll('video, audio, source, track, iframe, object, embed, form, input, button').forEach((el) => el.remove());
                  doc.querySelectorAll('[style]').forEach((el) => {
                    const st = el.getAttribute('style') || '';
                    if (/url\s*\(/i.test(st)) {
                      el.setAttribute('style', st.replace(/background(-image)?\s*:[^;]*url\s*\([^)]*\)[^;]*/gi, ''));
                    }
                  });
                  return doc.body.innerHTML;
                };
                if (fmt === 'word') {
                  const bodyHtml = buildExportBodyHtml(true);
                  const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${escapeHtml(safeTitle)}</title></head><body>${metaHtml}${bodyHtml}</body></html>`;
                  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${safeTitle}.doc`;
                  a.click();
                  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                } else {
                  const bodyHtml = buildExportBodyHtml(false);
                  void import('html2pdf.js')
                    .then(({ default: html2pdf }) => {
                      const box = document.createElement('div');
                      box.style.cssText = 'padding:24px;color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;max-width:780px;';
                      box.innerHTML = `${metaHtml}${bodyHtml}`;
                      return html2pdf()
                        .set({ filename: `${safeTitle}.pdf`, margin: 10, html2canvas: { scale: 2, useCORS: false } })
                        .from(box)
                        .save();
                    })
                    .catch((err: any) => {
                      onNotify?.(
                        err?.message ||
                          tr(lang, {
                            zh: 'PDF 导出失败，请重试',
                            'zh-TW': 'PDF 匯出失敗，請重試',
                            en: 'PDF export failed, please try again',
                            ja: 'PDF の書き出しに失敗しました',
                            ko: 'PDF 내보내기에 실패했습니다',
                            de: 'PDF-Export fehlgeschlagen',
                            fr: 'Échec de l’export PDF',
                            es: 'Error al exportar PDF'
                          }),
                        true
                      );
                    });
                }
              }}
              variant="pill"
              size="sm"
              align="right"
              minMenuWidth={132}
              leadingIcon={<FileDown className="h-3.5 w-3.5 shrink-0" />}
              ariaLabel={tr(lang, { zh: '导出文档', 'zh-TW': '匯出文件', en: 'Export', ja: 'エクスポート', ko: '내보내기', de: 'Exportieren', fr: 'Exporter', es: 'Exportar' })}
              options={[
                { value: 'word', label: tr(lang, { zh: '导出 Word', 'zh-TW': '匯出 Word', en: 'Export Word', ja: 'Word に書き出し', ko: 'Word 내보내기', de: 'Word exportieren', fr: 'Exporter Word', es: 'Exportar Word' }) },
                { value: 'pdf', label: tr(lang, { zh: '导出 PDF', 'zh-TW': '匯出 PDF', en: 'Export PDF', ja: 'PDF に書き出し', ko: 'PDF 내보내기', de: 'PDF exportieren', fr: 'Exporter PDF', es: 'Exportar PDF' }) }
              ]}
            />
          </div>
        </div>

        {/* Scrollable Spacious Reading Area */}
        <div className="thin-scroll flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
          <div className="mx-auto max-w-[980px] space-y-5">
            {isTrash && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-4 py-3">
                <div className="text-xs text-[var(--ink)]">
                  <div className="font-semibold text-[var(--amber)]">{t('inTrashBannerTitle')}</div>
                  <div className="mt-0.5 text-[var(--ink-muted)]">
                    {t('inTrashBannerDesc', { time: formatFullDateTime(email.deletedAt || email.createdAt, lang) })}
                  </div>
                </div>
                {canTrash && (
                  <button
                    type="button"
                    onClick={() => onRestore(email.id)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('restoreNow')}</span>
                  </button>
                )}
              </div>
            )}

            {!isTrash && email.isSpam && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-4 py-3">
                <div className="flex items-center gap-2.5 text-xs text-[var(--ink)]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--amber)]" />
                  <div>
                    <div className="font-semibold text-[var(--amber)]">{t('spamBannerTitle')}</div>
                    {email.spamReason && <div className="mt-0.5 text-[var(--ink-muted)]">{email.spamReason}</div>}
                  </div>
                </div>
                {onMarkSpam && (
                  <button
                    type="button"
                    onClick={() => onMarkSpam(email.id, false)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <span>{t('notSpamBtn')}</span>
                  </button>
                )}
              </div>
            )}

            {/* Subject & Metadata Block */}
            <div className="space-y-2.5 border-b border-[var(--hairline-soft)] pb-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  {activeTranslation && langMode === 'zh' ? (
                    <>
                      <h2 className="text-[22px] sm:text-[24px] font-bold leading-snug tracking-tight text-[var(--ink)] break-words">
                        {activeTranslation.subjectTranslated || email.subject || t('noSubject')}
                      </h2>
                      <div className="text-sm text-[var(--ink-muted)] break-words">{email.subject}</div>
                    </>
                  ) : (
                    <>
                      <h2 className="text-[22px] sm:text-[24px] font-bold leading-snug tracking-tight text-[var(--ink)] break-words">
                        {email.subject || t('noSubject')}
                      </h2>
                      {activeTranslation && langMode === 'bilingual' && activeTranslation.subjectTranslated && (
                        <div className="text-[15px] font-semibold leading-snug text-[var(--accent)] break-words">
                          {activeTranslation.subjectTranslated}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      email.isDraft
                        ? 'bg-[var(--amber-soft)] text-[var(--amber)]'
                        : email.direction === 'outbound'
                        ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                        : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    }`}
                  >
                    {email.isDraft ? t('draftBadge') : email.direction === 'outbound' ? t('outboundBadge') : t('inboundBadge')}
                  </span>
                  {email.direction === 'outbound' && !email.isDraft && (
                    <span
                      title={
                        [
                          email.events?.[email.events.length - 1]?.detail === 'Delivered internally to local domain alias'
                            ? tr(lang, {
                                zh: '已通过站内直投送达本地域名邮箱',
                                'zh-TW': '已透過站內直推送達本機網域信箱',
                                en: 'Delivered internally to local domain alias',
                                ja: '内部配送でローカルドメイン宛に配信済み',
                                ko: '내부 직배송으로 로컬 도메인 별칭에 전달됨',
                                de: 'Intern an lokalen Domain-Alias zugestellt',
                                fr: 'Distribué en interne vers l’alias local',
                                es: 'Entregado internamente al alias local'
                              })
                            : email.events?.[email.events.length - 1]?.detail === 'Accepted by Brevo Transactional API'
                            ? tr(lang, {
                                zh: '已由 Brevo 发信接口接收',
                                'zh-TW': '已由 Brevo 發信介面接收',
                                en: 'Accepted by Brevo Transactional API',
                                ja: 'Brevo API により受付済み',
                                ko: 'Brevo API에서 수락됨',
                                de: 'Von der Brevo API angenommen',
                                fr: 'Accepté par l’API Brevo',
                                es: 'Aceptado por la API de Brevo'
                              })
                            : email.events?.[email.events.length - 1]?.detail,
                          email.brevoMessageId
                        ]
                          .filter(Boolean)
                          .join('\n') || undefined
                      }
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-3 py-1 text-[11px] font-medium text-[var(--ink-secondary)]"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--emerald)]" />
                      <span className="font-semibold text-[var(--accent)]">
                        {email.status === 'delivered'
                          ? tr(lang, { zh: '已送达', 'zh-TW': '已送達', en: 'Delivered', ja: '配信済み', ko: '전달됨', de: 'Zugestellt', fr: 'Distribué', es: 'Entregado' })
                          : email.status === 'sent'
                          ? tr(lang, { zh: '已发送', 'zh-TW': '已傳送', en: 'Sent', ja: '送信済み', ko: '전송됨', de: 'Gesendet', fr: 'Envoyé', es: 'Enviado' })
                          : email.status === 'queued'
                          ? tr(lang, { zh: '队列中', 'zh-TW': '佇列中', en: 'Queued', ja: '送信待ち', ko: '대기 중', de: 'In Warteschlange', fr: 'En attente', es: 'En cola' })
                          : email.status === 'deferred'
                          ? tr(lang, { zh: '延迟投递', 'zh-TW': '延遲投遞', en: 'Deferred', ja: '遅延', ko: '지연됨', de: 'Verzögert', fr: 'Différé', es: 'Diferido' })
                          : email.status === 'opened'
                          ? tr(lang, { zh: '已阅读', 'zh-TW': '已閱讀', en: 'Opened', ja: '開封済み', ko: '열람됨', de: 'Geöffnet', fr: 'Ouvert', es: 'Abierto' })
                          : email.status === 'failed' || email.status === 'bounced'
                          ? tr(lang, { zh: '投递失败', 'zh-TW': '投遞失敗', en: 'Failed', ja: '配信失敗', ko: '전달 실패', de: 'Fehlgeschlagen', fr: 'Échec', es: 'Fallido' })
                          : email.status}
                      </span>
                    </span>
                  )}
                  <span className="liquid-pill whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-medium text-[var(--ink-secondary)]">
                    {t('deliveryAlias', { address: email.aliasAddress })}
                  </span>
                </div>
              </div>
            </div>

            {/* Single Message Card */}
            <div className="space-y-4">
              {[email].map((msg) => {
                const isActiveMsg = true;
                const senderLabel = msg.fromName || msg.fromAddress;
                const toSummary = msg.toList.map((r) => r.address).join(', ');
                const rawMsgTr =
                  translationsById[msg.id] || msg.translation || (msg.id === email.id ? activeTranslation : null);
                const msgTranslation = rawMsgTr && rawMsgTr.targetLang === targetCode ? rawMsgTr : null;

                return (
                  <article
                    key={msg.id}
                    className={`relative rounded-[22px] border pb-7 transition ${
                      isActiveMsg
                        ? 'border-[var(--glass-border)] bg-[var(--surface-body)] p-5 sm:p-6 pb-7 sm:pb-7 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.10)]'
                        : 'border-[var(--hairline-soft)] bg-[var(--surface-chip)] p-4 sm:p-5 pb-7 sm:pb-7 opacity-95'
                    }`}
                  >
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hairline-soft)] pb-3.5">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <SenderAvatar
                          email={msg.fromAddress}
                          name={msg.fromName}
                          avatarUrl={msg.fromAvatarUrl}
                          blockExternalImages={blockExternalImages}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-[15px] font-semibold text-[var(--ink)]">{senderLabel}</span>
                            <span className="text-xs font-mono text-[var(--ink-muted)]">&lt;{msg.fromAddress}&gt;</span>
                          </div>
                          <div className="text-xs text-[var(--ink-muted)]">
                            {t('recipientLabel')}
                            <span className="text-[var(--ink-secondary)] break-all">{toSummary}</span>
                          </div>
                        </div>
                      </div>
                      <span className="tabular-nums shrink-0 rounded-full bg-[var(--surface-chip)] px-3 py-1 text-xs font-medium text-[var(--ink-muted)]">
                        {formatFullDateTime(msg.createdAt, lang)}
                      </span>
                    </div>

                    <div data-email-body-pane className="min-w-0">
                    {msgTranslation && langMode !== 'original' && msgTranslation.pairs.length > 0 ? (
                      <div
                        style={bodyHeightPx ? { height: `${bodyHeightPx}px`, overflowY: 'auto' } : undefined}
                        className="space-y-3.5"
                      >
                        <div className="flex items-center justify-between rounded-xl bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent)]">
                          <span className="inline-flex items-center gap-1.5">
                            <Languages className="h-3.5 w-3.5" />
                            <span>{langMode === 'bilingual' ? t('bilingualBanner') : t('translatedOnlyBanner')}</span>
                          </span>
                          <span className="opacity-75">{t('autoTranslateTag')}</span>
                        </div>

                        {msgTranslation.pairs.map((pair, pIdx) => (
                          <div
                            key={pIdx}
                            className={`rounded-xl px-4 py-3 ${
                              langMode === 'bilingual'
                                ? 'border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] space-y-2'
                                : 'bg-transparent px-1 py-0.5'
                            }`}
                          >
                            {langMode === 'bilingual' && (
                              <p className="text-[14px] leading-[1.72] text-[var(--ink-secondary)] break-words">
                                {pair.source}
                              </p>
                            )}
                            <p
                              className={
                                langMode === 'bilingual'
                                  ? 'border-l-2 border-[var(--accent)] pl-3.5 text-[15px] font-medium leading-[1.75] text-[var(--ink)] break-words'
                                  : 'text-[15px] leading-[1.78] text-[var(--ink)] break-words'
                              }
                            >
                              {pair.target}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : msg.htmlBody ? (
                      <div className="space-y-2.5">
                        {blockExternalImages && /<img[^>]+src=["'](?:https?:\/\/|\/api\/proxy\/image\?)/i.test(msg.htmlBody) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-3.5 py-2 text-xs">
                            <span className="text-[var(--ink-secondary)]">
                              {tr(lang, { zh: '已自动拦截邮件中的外链图片，防止追踪 IP', 'zh-TW': '已自動攔截郵件中的外連圖片，防止追蹤 IP', en: 'Remote images blocked to protect your privacy', ja: 'IP追跡を防ぐため外部画像をブロックしました', ko: 'IP 추적을 막기 위해 외부 이미지를 차단했습니다', de: 'Externe Bilder aus Datenschutzgründen blockiert', fr: 'Images externes bloquées pour protéger votre confidentialité', es: 'Imágenes externas bloqueadas para proteger tu privacidad' })}
                            </span>
                            <button
                              type="button"
                              onClick={() => setBlockExternalImages(false)}
                              className="rounded-full bg-[var(--accent-soft)] px-3 py-0.5 font-semibold text-[var(--accent)] cursor-pointer"
                            >
                              {tr(lang, { zh: '加载外链图片', 'zh-TW': '載入外連圖片', en: 'Load images', ja: '画像を読み込む', ko: '이미지 로드', de: 'Bilder laden', fr: 'Charger les images', es: 'Cargar imágenes' })}
                            </button>
                          </div>
                        )}
                        <ShadowHtml
                          html={msg.htmlBody}
                          isDark={isDark}
                          blockExternalImages={blockExternalImages}
                          heightPx={bodyHeightPx}
                          resizing={resizingCard}
                        />
                      </div>
                    ) : (
                      <pre
                        style={bodyHeightPx ? { height: `${bodyHeightPx}px`, overflowY: 'auto' } : undefined}
                        className="whitespace-pre-wrap break-words font-sans text-[15px] leading-[1.78] text-[var(--ink)]"
                      >
                        {msg.textBody || t('noBody')}
                      </pre>
                    )}
                    </div>

                    {msg.attachments.length > 0 && (
                      <div className="mt-5 border-t border-[var(--hairline-soft)] pt-3.5">
                        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                          <Paperclip className="h-3.5 w-3.5" />
                          <span>{t('attachmentsCount', { count: msg.attachments.length })}</span>
                        </div>
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap gap-2">
                            {msg.attachments.map((att, attIdx) => {
                              const previewKey = `${msg.id}:${att.id || attIdx}`;
                              const previewKind = classifyPreviewableAttachment(att);
                              const isImage = previewKind === 'image';
                              const canPreview = previewKind !== null;
                              const canFetch = Boolean(att.downloadable && att.id);
                              const previewEntry = attachmentPreviewCache.get(previewKey);
                              const isPreviewOpen = Boolean(openPreviewKeys[previewKey]);
                              const isPreviewLoading = Boolean(loadingPreviewKeys[previewKey]);
                              const kind: 'image' | 'pdf' | 'text' = previewKind || 'image';
                              return (
                                <div
                                  key={`${att.filename}-${attIdx}`}
                                  className="liquid-pill inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs"
                                >
                                  <span className="max-w-[220px] truncate font-medium text-[var(--ink)]">
                                    {att.filename}
                                  </span>
                                  <span className="tabular-nums text-[var(--ink-muted)]">{formatBytes(att.size)}</span>
                                  {canFetch ? (
                                    <>
                                      {canPreview && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (isPreviewOpen) {
                                              setOpenPreviewKeys((prev) => ({ ...prev, [previewKey]: false }));
                                              return;
                                            }
                                            // Open immediately in 0ms (renders cached preview or instant loading skeleton)
                                            setOpenPreviewKeys((prev) => ({ ...prev, [previewKey]: true }));
                                            setPreviewErrors((prev) => {
                                              if (!prev[previewKey]) return prev;
                                              const next = { ...prev };
                                              delete next[previewKey];
                                              return next;
                                            });
                                            if (attachmentPreviewCache.has(previewKey)) {
                                              return;
                                            }
                                            setLoadingPreviewKeys((prev) => ({ ...prev, [previewKey]: true }));
                                            void loadAttachmentPreview(previewKey, msg.id, att.id!, kind)
                                              .then(() => {
                                                setPreviewTick((n) => n + 1);
                                              })
                                              .catch((err: any) => {
                                                setPreviewErrors((prev) => ({
                                                  ...prev,
                                                  [previewKey]: err?.message || tr(lang, { zh: '附件加载失败', 'zh-TW': '附件載入失敗', en: 'Failed to load attachment', ja: '添付ファイルの読み込みに失敗しました', ko: '첨부파일 로드 실패', de: 'Anhang konnte nicht geladen werden', fr: 'Échec du chargement de la pièce jointe', es: 'Error al cargar el adjunto' })
                                                }));
                                              })
                                              .finally(() => {
                                                setLoadingPreviewKeys((prev) => ({ ...prev, [previewKey]: false }));
                                              });
                                          }}
                                          className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                                        >
                                          {isPreviewLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                                          <span>{isPreviewOpen ? t('hidePreviewBtn') : isImage ? t('previewImageBtn') : tr(lang, { zh: '预览', 'zh-TW': '預覽', en: 'Preview', ja: 'プレビュー', ko: '미리보기', de: 'Vorschau', fr: 'Aperçu', es: 'Vista previa' })}</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (previewEntry) {
                                            const a = document.createElement('a');
                                            a.href = previewEntry.url;
                                            a.download = att.filename;
                                            a.click();
                                            return;
                                          }
                                          void api
                                            .downloadProtectedFile(
                                              `/api/emails/${msg.id}/attachments/${encodeURIComponent(att.id!)}?download=1`,
                                              att.filename
                                            )
                                            .catch((err: any) => {
                                              onNotify?.(err?.message || t('operationFailed'), true);
                                            });
                                        }}
                                        className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-chip)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink)] hover:text-[var(--accent)] cursor-pointer"
                                      >
                                        <Download className="h-3 w-3" />
                                        <span>{t('downloadAttachmentBtn')}</span>
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                                      {t('attachmentUnavailable')}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {Object.entries(openPreviewKeys)
                            .filter(([key, isOpen]) => isOpen && key.startsWith(`${msg.id}:`))
                            .map(([key]) => {
                              const entry = attachmentPreviewCache.get(key);
                              const errMsg = previewErrors[key];
                              return (
                                <div
                                  key={key}
                                  className="overflow-hidden rounded-xl border border-[var(--hairline-soft)] bg-black/5 p-2"
                                >
                                  {errMsg ? (
                                    <div className="flex h-20 items-center justify-center rounded-lg bg-[var(--danger-soft)] text-xs font-medium text-[var(--danger)]">
                                      {errMsg}
                                    </div>
                                  ) : !entry ? (
                                    <div className="flex h-28 items-center justify-center gap-2 rounded-lg bg-[var(--surface-input)] text-xs text-[var(--ink-muted)]">
                                      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                                      <span>
                                        {tr(lang, { zh: '正在加载附件预览', 'zh-TW': '正在載入附件預覽', en: 'Loading preview', ja: 'プレビューを読み込み中', ko: '미리보기 불러오는 중', de: 'Vorschau wird geladen', fr: 'Chargement de l’aperçu', es: 'Cargando vista previa' })}
                                        {attachmentProgressMap.get(key) ? ` ${attachmentProgressMap.get(key)}%` : '...'}
                                      </span>
                                    </div>
                                  ) : entry.kind === 'image' ? (
                                    <img src={entry.url} alt="Attachment preview" className="max-h-72 rounded-lg object-contain" />
                                  ) : entry.kind === 'pdf' ? (
                                    entry.isValidPdf === false ? (
                                      <div className="flex h-24 items-center justify-center rounded-lg bg-[var(--danger-soft)] px-4 text-center text-xs font-medium text-[var(--danger)]">
                                        {tr(lang, {
                                          zh: '文件内容不是有效的 PDF（%PDF- 魔数不匹配），已拦截内联预览，请谨慎下载。',
                                          'zh-TW': '檔案內容不是有效的 PDF，已攔截內嵌預覽，請謹慎下載。',
                                          en: 'Invalid PDF header (%PDF- mismatch). Inline preview blocked for safety.',
                                          ja: '有効な PDF ではありません。安全のためプレビューをブロックしました。',
                                          ko: '유효한 PDF 헤더가 아닙니다. 보안을 위해 미리보기가 차단되었습니다.',
                                          de: 'Ungültiger PDF-Header. Vorschau aus Sicherheitsgründen blockiert.',
                                          fr: 'En-tête PDF invalide. Aperçu bloqué par sécurité.',
                                          es: 'Encabezado PDF no válido. Vista previa bloqueada por seguridad.'
                                        })}
                                      </div>
                                    ) : (
                                      <div className="space-y-1.5">
                                        <iframe
                                          src={entry.url}
                                          title={tr(lang, {
                                            zh: 'PDF 预览',
                                            'zh-TW': 'PDF 預覽',
                                            en: 'PDF preview',
                                            ja: 'PDF プレビュー',
                                            ko: 'PDF 미리보기',
                                            de: 'PDF-Vorschau',
                                            fr: 'Aperçu PDF',
                                            es: 'Vista previa PDF'
                                          })}
                                          sandbox=""
                                          className="h-[460px] w-full rounded-lg border border-[var(--hairline-soft)] bg-white"
                                        />
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] px-1">
                                          <span>
                                            {tr(lang, {
                                              zh: '注：严格沙箱隔离模式下部分浏览器会拦截内联 PDF 查看器，如显示空白请点击右侧按钮下载查看。',
                                              'zh-TW': '註：嚴格沙箱隔離模式下部分瀏覽器會攔截內嵌 PDF，如顯示空白請點擊右側按鈕下載檢視。',
                                              en: 'Note: Strict sandbox isolation may disable the built-in PDF viewer in some browsers. If blank, download directly.',
                                              ja: '注：厳格なサンドボックス下では一部ブラウザでPDFが表示されない場合があります。空欄の場合はダウンロードしてください。',
                                              ko: '참고: 엄격한 샌드박스 환경에서는 일부 브라우저의 PDF 뷰어가 차단될 수 있습니다. 빈 화면이면 다운로드하세요.',
                                              de: 'Hinweis: Die strenge Sandbox kann den integrierten PDF-Viewer blockieren. Falls leer, direkt herunterladen.',
                                              fr: 'Remarque : le bac à sable strict peut bloquer le lecteur PDF intégré. Téléchargez le fichier si vide.',
                                              es: 'Nota: el aislamiento estricto puede bloquear el visor PDF. Descárgalo si aparece en blanco.'
                                            })}
                                          </span>
                                          <a
                                            href={entry.url}
                                            download={
                                              msg.attachments.find((a, idx) => `${msg.id}:${a.id || idx}` === key)?.filename ||
                                              'document.pdf'
                                            }
                                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                                          >
                                            <Download className="h-3 w-3" />
                                            <span>{t('downloadAttachmentBtn')}</span>
                                          </a>
                                        </div>
                                      </div>
                                    )
                                  ) : (
                                    <pre className="thin-scroll max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--surface-input)] p-3 font-mono text-xs text-[var(--ink)]">
                                      {entry.text || ''}
                                    </pre>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    <div
                      role="presentation"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const articleEl = e.currentTarget.closest('article');
                        const bodyPane = articleEl?.querySelector('[data-email-body-pane]');
                        const targetEl = bodyPane?.querySelector('iframe') || bodyPane;
                        const startHeight = targetEl ? targetEl.getBoundingClientRect().height : 240;
                        const startY = e.clientY;
                        cleanupCardDragRef.current?.();
                        setResizingCard(true);
                        const onMove = (ev: PointerEvent) => {
                          const next = Math.round(
                            Math.min(6000, Math.max(140, startHeight + (ev.clientY - startY)))
                          );
                          setBodyHeightPx(next);
                        };
                        const onEnd = () => {
                          setResizingCard(false);
                          window.removeEventListener('pointermove', onMove);
                          window.removeEventListener('pointerup', onEnd);
                          window.removeEventListener('pointercancel', onEnd);
                          cleanupCardDragRef.current = null;
                        };
                        window.addEventListener('pointermove', onMove);
                        window.addEventListener('pointerup', onEnd);
                        window.addEventListener('pointercancel', onEnd);
                        cleanupCardDragRef.current = onEnd;
                      }}
                      className="group absolute bottom-1.5 right-1.5 flex h-6 w-6 items-end justify-end p-0.5 text-[var(--ink-muted)] opacity-65 transition hover:text-[var(--accent)] hover:opacity-100 cursor-ns-resize touch-none select-none"
                    >
                      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="h-3.5 w-3.5">
                        <path
                          d="M3.2 11.2L11.2 3.2M7.2 11.2L11.2 7.2"
                          stroke="currentColor"
                          strokeWidth="1.35"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>

      </section>
    </div>
  );
}
