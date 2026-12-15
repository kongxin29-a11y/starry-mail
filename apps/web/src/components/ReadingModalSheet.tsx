import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bold,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Eye,
  FileDown,
  FileText,
  Forward,
  Italic,
  Languages,
  Link2,
  List,
  Loader2,
  Mail,
  Paperclip,
  PenLine,
  Quote,
  RefreshCw,
  Reply,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Users,
  X
} from 'lucide-react';
import type { AliasItem, EmailRecord, EmailTranslation } from '@relay-mail/shared';
import { api } from '../lib/api.ts';
import {
  applyMarkdownMarkup,
  formatBodyToHtml,
  parseEmailTags,
  readFilesAsAttachments,
  type ComposerAttachmentItem
} from '../lib/compose-helpers.ts';
import { formatBytes, formatFullDateTime, getInitial } from '../lib/format.ts';
import { useI18n, type AppLang } from '../lib/i18n.tsx';
import { GlassSelect } from './GlassSelect.tsx';
import { RichFormatToolbar } from './RichFormatToolbar.tsx';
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

export interface InlineReplySendPayload {
  fromAliasId: number;
  to: Array<{ address: string }>;
  cc: Array<{ address: string }>;
  bcc: Array<{ address: string }>;
  subject: string;
  textBody: string;
  htmlBody: string;
  attachments: ComposerAttachmentItem[];
  mode: 'shared' | 'individual';
}

export interface InlineReplyDraftPayload {
  fromAliasId: number;
  to: Array<{ address: string }>;
  cc: Array<{ address: string }>;
  bcc: Array<{ address: string }>;
  subject: string;
  textBody: string;
  htmlBody: string;
}

interface ReadingModalSheetProps {
  email: EmailRecord;
  thread: EmailRecord[];
  aliases: AliasItem[];
  recentContacts?: string[];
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
  onQuickReplySend: (email: EmailRecord, payload: InlineReplySendPayload) => Promise<void>;
  onQuickSaveDraft?: (payload: InlineReplyDraftPayload) => Promise<void>;
  onCopyOtp: (code: string) => void;
  onTranslationUpdated?: (emailId: number, translation: EmailTranslation) => void;
  onNotify?: (msg: string, isError?: boolean) => void;
  canSend?: boolean;
  canTrash?: boolean;
  canPermanentDelete?: boolean;
  canTranslate?: boolean;
}

export function ReadingModalSheet({
  email,
  thread,
  aliases,
  recentContacts = [],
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
  onQuickReplySend,
  onQuickSaveDraft,
  onCopyOtp,
  onTranslationUpdated,
  onNotify,
  canSend = true,
  canTrash = true,
  canPermanentDelete = true,
  canTranslate = true
}: ReadingModalSheetProps) {
  const { lang, t } = useI18n();
  const [forceOriginalCanvas, setForceOriginalCanvas] = useState(false);
  const [blockExternalImages, setBlockExternalImages] = useState(true);
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [langMode, setLangMode] = useState<ReadingLanguageMode>('original');
  const [translating, setTranslating] = useState(false);
  const [translationsById, setTranslationsById] = useState<Record<number, EmailTranslation>>({});
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});

  // Built-in Full Inline Reply Studio state
  const defaultReplyFromId = useMemo(() => {
    const ownMatch = aliases.find((a) => a.id === email.aliasId);
    return ownMatch?.id || aliases[0]?.id || email.aliasId || 0;
  }, [aliases, email.aliasId]);

  const initialRecipient =
    email.direction === 'outbound' ? email.toList?.[0]?.address || email.fromAddress : email.fromAddress;
  const initialSubject = email.subject?.startsWith('Re:') ? email.subject : `Re: ${email.subject || t('noSubject')}`;

  const [replyFromAliasId, setReplyFromAliasId] = useState<number>(defaultReplyFromId);
  const [replyToList, setReplyToList] = useState<string[]>(initialRecipient ? [initialRecipient] : []);
  const [replyToInput, setReplyToInput] = useState('');
  const [replyCcList, setReplyCcList] = useState<string[]>([]);
  const [replyCcInput, setReplyCcInput] = useState('');
  const [replyBccList, setReplyBccList] = useState<string[]>([]);
  const [replyBccInput, setReplyBccInput] = useState('');
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [showSubjectEdit, setShowSubjectEdit] = useState(false);
  const [replySubject, setReplySubject] = useState(initialSubject);
  const [quickReplyText, setQuickReplyText] = useState('');
  const [replyRichMode, setReplyRichMode] = useState(true);
  const [replyAttachments, setReplyAttachments] = useState<ComposerAttachmentItem[]>([]);
  const [replySendMode, setReplySendMode] = useState<'shared' | 'individual'>('shared');
  const [replyModeMenuOpen, setReplyModeMenuOpen] = useState(false);
  const [replyTemplateOpen, setReplyTemplateOpen] = useState(false);
  const [replyContactsOpen, setReplyContactsOpen] = useState(false);
  const [replyCollapsed, setReplyCollapsed] = useState(false);
  const [sendingQuick, setSendingQuick] = useState(false);
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      Object.values(previewUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previewUrls]);

  useEffect(() => {
    const nextFrom = aliases.find((a) => a.id === email.aliasId)?.id || aliases[0]?.id || email.aliasId || 0;
    const nextTo = email.direction === 'outbound' ? email.toList?.[0]?.address || email.fromAddress : email.fromAddress;
    const nextSubject = email.subject?.startsWith('Re:') ? email.subject : `Re: ${email.subject || t('noSubject')}`;
    setReplyFromAliasId(nextFrom);
    setReplyToList(nextTo ? [nextTo] : []);
    setReplyToInput('');
    setReplyCcList([]);
    setReplyCcInput('');
    setReplyBccList([]);
    setReplyBccInput('');
    setShowCcBcc(false);
    setShowSubjectEdit(false);
    setReplySubject(nextSubject);
    setReplyAttachments([]);
    setReplyTemplateOpen(false);
    setReplyContactsOpen(false);
    setReplyModeMenuOpen(false);
    setReplyCollapsed(false);
    setBlockExternalImages(email.direction === 'inbound');
  }, [email.id, aliases]);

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
    setTranslating(true);
    try {
      const res = await api.translateEmail(email.id, force, lang);
      if (res.translation) {
        setTranslationsById((prev) => ({ ...prev, [email.id]: res.translation! }));
        onTranslationUpdated?.(email.id, res.translation);
        setLangMode('bilingual');
      } else {
        onNotify?.(t('alreadyChineseNotify'));
      }
    } catch (err: any) {
      onNotify?.(err?.message || t('translateFailedNotify'), true);
    } finally {
      setTranslating(false);
    }
  }

  const isTrash = Boolean(email.deletedAt);
  const conversationList = thread.length > 1 ? thread : [email];
  const canQuickReply = canSend && !isTrash && !email.isDraft;

  function commitTags(raw: string, list: string[], setter: (next: string[]) => void, clearInput: () => void) {
    const parsed = parseEmailTags(raw);
    if (parsed.length > 0) {
      setter(Array.from(new Set([...list, ...parsed])));
      clearInput();
    }
  }

  async function handleQuickSubmit(e: FormEvent) {
    e.preventDefault();
    const finalTo = Array.from(new Set([...replyToList, ...parseEmailTags(replyToInput)]));
    const finalCc = Array.from(new Set([...replyCcList, ...parseEmailTags(replyCcInput)]));
    const finalBcc = Array.from(new Set([...replyBccList, ...parseEmailTags(replyBccInput)]));
    if (finalTo.length === 0) {
      onNotify?.(t('enterValidRecipient'), true);
      return;
    }
    if (!quickReplyText.trim() || sendingQuick) return;
    setSendingQuick(true);
    try {
      await onQuickReplySend(email, {
        fromAliasId: replyFromAliasId,
        to: finalTo.map((address) => ({ address })),
        cc: finalCc.map((address) => ({ address })),
        bcc: finalBcc.map((address) => ({ address })),
        subject: replySubject.trim() || initialSubject,
        textBody: quickReplyText.trim(),
        htmlBody: formatBodyToHtml(quickReplyText.trim(), replyRichMode),
        attachments: replyAttachments,
        mode: replySendMode
      });
      setQuickReplyText('');
      setReplyAttachments([]);
      setReplyToList(finalTo);
      setReplyToInput('');
    } finally {
      setSendingQuick(false);
    }
  }

  async function handleSaveReplyDraft() {
    if (!onQuickSaveDraft) return;
    const finalTo = Array.from(new Set([...replyToList, ...parseEmailTags(replyToInput)]));
    const finalCc = Array.from(new Set([...replyCcList, ...parseEmailTags(replyCcInput)]));
    const finalBcc = Array.from(new Set([...replyBccList, ...parseEmailTags(replyBccInput)]));
    await onQuickSaveDraft({
      fromAliasId: replyFromAliasId,
      to: finalTo.map((address) => ({ address })),
      cc: finalCc.map((address) => ({ address })),
      bcc: finalBcc.map((address) => ({ address })),
      subject: replySubject.trim() || initialSubject,
      textBody: quickReplyText,
      htmlBody: formatBodyToHtml(quickReplyText, replyRichMode)
    });
  }

  async function handleReplyFileSelect(files: FileList | null) {
    const loaded = await readFilesAsAttachments(files);
    if (loaded.length > 0) {
      setReplyAttachments((prev) => [...prev, ...loaded]);
    }
  }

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
                    onClick={() => onPermanentDelete(email.id)}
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
                      onClick={() => {
                        setReplyCollapsed(false);
                        window.setTimeout(() => replyTextareaRef.current?.focus(), 20);
                      }}
                      aria-label={t('replyWindowTitle')}
                      className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Reply className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden md:inline">{t('expandReplyBtn')}</span>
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

            <button
              type="button"
              onClick={() => void api.downloadProtectedFile(`/api/emails/${email.id}/export`, `email-${email.id}.eml`)}
              aria-label={t('exportEmlBtn')}
              className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5 shrink-0" />
              <span>{t('exportEmlBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => setForceOriginalCanvas((v) => !v)}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium cursor-pointer ${
                forceOriginalCanvas
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--glass-border)] bg-[var(--surface-chip)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>{forceOriginalCanvas ? t('originalCanvas') : t('adaptiveCanvas')}</span>
            </button>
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
                <button
                  type="button"
                  onClick={() => onRestore(email.id)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t('restoreNow')}</span>
                </button>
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
                  {conversationList.length > 1 && (
                    <span className="rounded-full bg-[var(--surface-chip)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)]">
                      {t('threadMessagesChip', { count: conversationList.length })}
                    </span>
                  )}
                  <span className="liquid-pill whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-medium text-[var(--ink-secondary)]">
                    {t('deliveryAlias', { address: email.aliasAddress })}
                  </span>
                </div>
              </div>
            </div>

            {/* Message Thread Cards */}
            <div className="space-y-4">
              {conversationList.map((msg, idx) => {
                const isActiveMsg = msg.id === email.id || idx === conversationList.length - 1;
                const senderLabel = msg.fromName || msg.fromAddress;
                const toSummary = msg.toList.map((r) => r.address).join(', ');
                const events = msg.id === email.id ? email.events || msg.events : msg.events;
                const rawMsgTr =
                  translationsById[msg.id] || msg.translation || (msg.id === email.id ? activeTranslation : null);
                const msgTranslation = rawMsgTr && rawMsgTr.targetLang === targetCode ? rawMsgTr : null;

                return (
                  <article
                    key={msg.id}
                    className={`rounded-[22px] border transition ${
                      isActiveMsg
                        ? 'border-[var(--glass-border)] bg-[var(--surface-body)] p-5 sm:p-6 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.10)]'
                        : 'border-[var(--hairline-soft)] bg-[var(--surface-chip)] p-4 sm:p-5 opacity-95'
                    }`}
                  >
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hairline-soft)] pb-3.5">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-strong)] text-sm font-bold text-[var(--ink)]">
                          {getInitial(senderLabel)}
                        </div>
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

                    {msg.direction === 'outbound' && !msg.isDraft && (
                      <div className="mb-4 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[var(--ink-secondary)]">
                            {t('brevoReceiptStatus')}
                            <span className="text-[var(--accent)]">{msg.status}</span>
                          </span>
                          {msg.brevoMessageId && (
                            <span className="font-mono text-[11px] text-[var(--ink-muted)]">{msg.brevoMessageId}</span>
                          )}
                        </div>
                        {events && events.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {events.map((ev) => (
                              <div
                                key={ev.id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--glass-strong)] px-2.5 py-0.5 text-[11px]"
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--emerald)]" />
                                <span className="font-semibold text-[var(--ink)]">{ev.eventType}</span>
                                <span className="text-[var(--ink-muted)]">{ev.detail}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {msgTranslation && langMode !== 'original' && msgTranslation.pairs.length > 0 ? (
                      <div className="space-y-3.5">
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
                        {blockExternalImages && /<img[^>]+src=["']https?:\/\//i.test(msg.htmlBody) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-3.5 py-2 text-xs">
                            <span className="text-[var(--ink-secondary)]">已自动拦截邮件中的外链图片，防止追踪 IP</span>
                            <button
                              type="button"
                              onClick={() => setBlockExternalImages(false)}
                              className="rounded-full bg-[var(--accent-soft)] px-3 py-0.5 font-semibold text-[var(--accent)] cursor-pointer"
                            >
                              加载外链图片
                            </button>
                          </div>
                        )}
                        <ShadowHtml
                          html={msg.htmlBody}
                          isDark={isDark}
                          forceOriginalCanvas={forceOriginalCanvas}
                          blockExternalImages={blockExternalImages}
                        />
                      </div>
                    ) : (
                      <pre className="whitespace-pre-wrap break-words font-sans text-[15px] leading-[1.78] text-[var(--ink)]">
                        {msg.textBody || t('noBody')}
                      </pre>
                    )}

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
                              const isImage = att.mimeType.startsWith('image/');
                              const canFetch = Boolean(att.downloadable && att.id);
                              const previewUrl = previewUrls[previewKey];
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
                                      {isImage && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            if (previewUrl) {
                                              URL.revokeObjectURL(previewUrl);
                                              setPreviewUrls((prev) => {
                                                const next = { ...prev };
                                                delete next[previewKey];
                                                return next;
                                              });
                                              return;
                                            }
                                            const url = await api.fetchEmailAttachmentBlobUrl(msg.id, att.id!);
                                            setPreviewUrls((prev) => ({ ...prev, [previewKey]: url }));
                                          }}
                                          className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                                        >
                                          {previewUrl ? t('hidePreviewBtn') : t('previewImageBtn')}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void api.downloadProtectedFile(
                                            `/api/emails/${msg.id}/attachments/${encodeURIComponent(att.id!)}?download=1`,
                                            att.filename
                                          )
                                        }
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
                          {Object.entries(previewUrls)
                            .filter(([key]) => key.startsWith(`${msg.id}:`))
                            .map(([key, url]) => (
                              <div
                                key={key}
                                className="overflow-hidden rounded-xl border border-[var(--hairline-soft)] bg-black/5 p-2"
                              >
                                <img src={url} alt="Attachment preview" className="max-h-72 rounded-lg object-contain" />
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </div>

        {/* Full Built-In Inline Reply Studio (Sender Picker, Recipients/Contacts, CC/BCC, Subject, Rich Text, Attachments, Drafts, Send Modes) */}
        {canQuickReply && (
          <form
            onSubmit={handleQuickSubmit}
            className="shrink-0 border-t border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-4 py-3 sm:px-6 sm:py-3.5"
          >
            <div className="mx-auto max-w-[980px] space-y-2">
              {/* Row 1: Direct Sender Picker + Multi-Recipient To Tags + Contacts + CC/BCC + Subject + Collapse */}
              <div className="flex flex-wrap items-center gap-2">
                {aliases.length > 0 && (
                  <GlassSelect
                    value={String(replyFromAliasId)}
                    onChange={(val) => setReplyFromAliasId(Number(val))}
                    ariaLabel={t('selectSenderIdentity')}
                    variant="chip"
                    minMenuWidth={280}
                    className="max-w-[260px] shrink-0"
                    leadingIcon={<Mail className="h-3.5 w-3.5 text-[var(--accent)]" />}
                    options={aliases.map((alias) => ({
                      value: String(alias.id),
                      label: alias.address,
                      badge: alias.label || (alias.isPrimary ? 'Primary' : undefined),
                      dotColor: alias.status === 'muted' ? 'amber' : 'emerald'
                    }))}
                  />
                )}

                <span className="text-xs text-[var(--ink-muted)]">→</span>

                <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-1 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-2.5 py-1">
                  {replyToList.map((addr) => (
                    <span
                      key={addr}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
                    >
                      <span>{addr}</span>
                      <button
                        type="button"
                        onClick={() => setReplyToList((prev) => prev.filter((item) => item !== addr))}
                        className="hover:opacity-75 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={replyToInput}
                    onChange={(e) => setReplyToInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
                        if (replyToInput.trim()) {
                          e.preventDefault();
                          commitTags(replyToInput, replyToList, setReplyToList, () => setReplyToInput(''));
                        }
                      }
                    }}
                    onBlur={() => commitTags(replyToInput, replyToList, setReplyToList, () => setReplyToInput(''))}
                    placeholder={t('addRecipientPlaceholder')}
                    className="h-6 min-w-[130px] flex-1 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                  />
                </div>

                <div className="relative flex flex-wrap items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setReplyContactsOpen((v) => !v)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[var(--surface-chip)] px-2.5 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('recentContactsBtn')}</span>
                  </button>
                  {replyContactsOpen && (
                    <>
                      <div onClick={() => setReplyContactsOpen(false)} className="fixed inset-0 z-20" />
                      <div className="liquid-sheet absolute bottom-9 right-0 z-30 max-h-52 w-64 overflow-y-auto rounded-xl p-1 text-xs shadow-xl">
                        {recentContacts.length === 0 ? (
                          <div className="px-2.5 py-2 text-center text-[11px] text-[var(--ink-muted)]">
                            {t('noRecentContacts')}
                          </div>
                        ) : (
                          recentContacts.map((addr) => (
                            <button
                              key={addr}
                              type="button"
                              onClick={() => {
                                setReplyToList((prev) => Array.from(new Set([...prev, addr])));
                                setReplyContactsOpen(false);
                              }}
                              className="flex w-full items-center truncate rounded-lg px-2.5 py-1.5 text-left font-mono text-[11px] text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                            >
                              {addr}
                            </button>
                          ))
                        )}
                      </div>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setReplyCollapsed(false);
                      setShowCcBcc((v) => !v);
                    }}
                    className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-xl px-2.5 text-[11px] font-medium cursor-pointer ${
                      showCcBcc
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--surface-chip)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {showCcBcc ? t('hideCcBcc') : t('showCcBcc')}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setReplyCollapsed(false);
                      setShowSubjectEdit((v) => !v);
                    }}
                    className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-xl px-2.5 text-[11px] font-medium cursor-pointer ${
                      showSubjectEdit
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--surface-chip)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {t('toggleSubjectBtn')}
                  </button>

                  <button
                    type="button"
                    onClick={() => setReplyCollapsed((v) => !v)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--hairline-soft)] px-2.5 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    {replyCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    <span>{replyCollapsed ? t('expandReplyBtn') : t('collapseReplyBtn')}</span>
                  </button>
                </div>
              </div>

              {!replyCollapsed && (
                <>
                  {showSubjectEdit && (
                    <div className="flex items-center gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3 py-1.5">
                      <span className="shrink-0 text-[11px] font-medium text-[var(--ink-muted)]">{t('subjectLabel')}</span>
                      <input
                        type="text"
                        value={replySubject}
                        onChange={(e) => setReplySubject(e.target.value)}
                        className="h-6 flex-1 bg-transparent text-xs font-medium text-[var(--ink)] outline-none"
                      />
                    </div>
                  )}

                  {showCcBcc && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-2.5 py-1">
                        <span className="shrink-0 text-[11px] font-medium text-[var(--ink-muted)]">{t('ccLabel')}</span>
                        {replyCcList.map((addr) => (
                          <span
                            key={addr}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-chip)] px-1.5 py-0.5 text-[11px] text-[var(--ink)]"
                          >
                            <span>{addr}</span>
                            <button type="button" onClick={() => setReplyCcList((p) => p.filter((x) => x !== addr))}>
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                        <input
                          type="text"
                          value={replyCcInput}
                          onChange={(e) => setReplyCcInput(e.target.value)}
                          onBlur={() => commitTags(replyCcInput, replyCcList, setReplyCcList, () => setReplyCcInput(''))}
                          placeholder={t('ccPlaceholder')}
                          className="h-6 min-w-[100px] flex-1 bg-transparent text-xs text-[var(--ink)] outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-2.5 py-1">
                        <span className="shrink-0 text-[11px] font-medium text-[var(--ink-muted)]">{t('bccLabel')}</span>
                        {replyBccList.map((addr) => (
                          <span
                            key={addr}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-chip)] px-1.5 py-0.5 text-[11px] text-[var(--ink)]"
                          >
                            <span>{addr}</span>
                            <button type="button" onClick={() => setReplyBccList((p) => p.filter((x) => x !== addr))}>
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                        <input
                          type="text"
                          value={replyBccInput}
                          onChange={(e) => setReplyBccInput(e.target.value)}
                          onBlur={() => commitTags(replyBccInput, replyBccList, setReplyBccList, () => setReplyBccInput(''))}
                          placeholder={t('bccPlaceholder')}
                          className="h-6 min-w-[100px] flex-1 bg-transparent text-xs text-[var(--ink)] outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Row 2: Rich Formatting Tools + Templates + Clear + Attachments + Draft */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {replyRichMode && (
                        <RichFormatToolbar
                          compact
                          onApply={(prefix, suffix, placeholder) =>
                            applyMarkdownMarkup(
                              replyTextareaRef.current,
                              quickReplyText,
                              setQuickReplyText,
                              prefix,
                              suffix,
                              placeholder
                            )
                          }
                        />
                      )}

                      <div className="relative flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReplyTemplateOpen((v) => !v)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[var(--surface-chip)] px-2.5 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                        >
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span>{t('insertTemplateBtn')}</span>
                        </button>
                        {replyTemplateOpen && (
                          <div className="liquid-sheet absolute bottom-9 left-0 z-30 w-44 rounded-xl p-1 text-xs shadow-lg">
                            {[
                              {
                                label: t('templateOtpReply'),
                                text: '您好，验证码已收到并完成核验，感谢您的支持！'
                              },
                              {
                                label: t('templateConfirm'),
                                text: '您好，来信已收悉，我们将尽快跟进处理并回复您。'
                              },
                              {
                                label: t('templateFollowup'),
                                text: '您好，关于此前的沟通事项，请问目前进度如何？期待您的反馈。'
                              }
                            ].map((tpl) => (
                              <button
                                key={tpl.label}
                                type="button"
                                onClick={() => {
                                  setQuickReplyText((prev) => (prev.trim() ? `${prev}\n\n${tpl.text}` : tpl.text));
                                  setReplyTemplateOpen(false);
                                  replyTextareaRef.current?.focus();
                                }}
                                className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                              >
                                {tpl.label}
                              </button>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setReplyRichMode((v) => !v)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[var(--surface-chip)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <FileText className="h-3 w-3 shrink-0" />
                          <span>{replyRichMode ? t('richModeBtn') : t('plainModeBtn')}</span>
                        </button>

                        <label className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[var(--surface-chip)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer">
                          <Paperclip className="h-3 w-3 shrink-0" />
                          <span>{t('addAttachment')}</span>
                          <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              void handleReplyFileSelect(e.target.files);
                              e.target.value = '';
                            }}
                          />
                        </label>

                        {quickReplyText && (
                          <button
                            type="button"
                            onClick={() => setQuickReplyText('')}
                            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[var(--surface-chip)] px-2.5 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3 shrink-0" />
                            <span>{t('clearBodyBtn')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {onQuickSaveDraft && (
                      <button
                        type="button"
                        onClick={() => void handleSaveReplyDraft()}
                        className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--hairline)] bg-[var(--surface-chip)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5 shrink-0" />
                        <span>{t('saveDraft')}</span>
                      </button>
                    )}
                  </div>

                  {replyAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {replyAttachments.map((att, idx) => (
                        <div
                          key={`${att.name}-${idx}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--surface-chip)] px-2.5 py-1 text-xs"
                        >
                          <span className="max-w-[180px] truncate font-medium text-[var(--ink)]">{att.name}</span>
                          <button
                            type="button"
                            onClick={() => setReplyAttachments((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Row 3: Editor + Split Send Mode & Submit Button */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <textarea
                      ref={replyTextareaRef}
                      rows={3}
                      value={quickReplyText}
                      onChange={(e) => setQuickReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          void handleQuickSubmit(e);
                        }
                      }}
                      placeholder={t('replyPlaceholderRich')}
                      className="min-h-[80px] max-h-40 flex-1 resize-y rounded-2xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--ink)] outline-none focus:border-[var(--accent)] placeholder:text-[var(--ink-muted)]"
                    />

                    <div className="relative flex shrink-0 items-center gap-1.5">
                      <button
                        type="submit"
                        disabled={sendingQuick || !quickReplyText.trim()}
                        className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-l-2xl rounded-r-md bg-[var(--accent)] px-5 text-xs font-semibold text-white shadow-[0_6px_18px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[var(--accent-hover)] disabled:opacity-45 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {sendingQuick
                            ? t('sending')
                            : replySendMode === 'individual'
                            ? t('sendIndividual')
                            : t('sendReply')}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setReplyModeMenuOpen((v) => !v)}
                        aria-label={t('selectDeliveryMode')}
                        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-l-md rounded-r-2xl bg-[var(--accent)] text-white shadow-[0_6px_18px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[var(--accent-hover)] cursor-pointer"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </button>

                      {replyModeMenuOpen && (
                        <>
                          <div onClick={() => setReplyModeMenuOpen(false)} className="fixed inset-0 z-20" />
                          <div className="liquid-sheet animate-menu-in absolute right-0 bottom-12 z-30 w-56 rounded-2xl p-1.5 shadow-2xl">
                            <button
                              type="button"
                              onClick={() => {
                                setReplySendMode('shared');
                                setReplyModeMenuOpen(false);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                                replySendMode === 'shared'
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'hover:bg-[var(--glass-hover)]'
                              }`}
                            >
                              <div>
                                <div className="font-semibold">{t('sharedSendTitle')}</div>
                                <div className="text-[10.5px] opacity-75">{t('sharedSendDesc')}</div>
                              </div>
                              {replySendMode === 'shared' && <Check className="h-3.5 w-3.5 shrink-0" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReplySendMode('individual');
                                setReplyModeMenuOpen(false);
                              }}
                              className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                                replySendMode === 'individual'
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'hover:bg-[var(--glass-hover)]'
                              }`}
                            >
                              <div>
                                <div className="font-semibold">{t('individualSendTitle')}</div>
                                <div className="text-[10.5px] opacity-75">{t('individualSendDesc')}</div>
                              </div>
                              {replySendMode === 'individual' && <Check className="h-3.5 w-3.5 shrink-0" />}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
