import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  FileText,
  Mail,
  Paperclip,
  Save,
  Send,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import type { AliasItem, EmailRecord, ReplyTemplateItem } from '@starry-mail/shared';
import { getErrorMessage } from '../lib/errors.ts';
import { api } from '../lib/api.ts';
import { useFocusTrap } from '../hooks/useFocusTrap.ts';
import {
  applyMarkdownMarkup,
  formatBodyToHtml as formatSharedBodyToHtml,
  hasInvalidEmailTokens,
  parseEmailTags,
  readFilesAsAttachments
} from '../lib/compose-helpers.ts';
import { formatBytes } from '../lib/format.ts';
import { glassConfirm } from './GlassDialog.tsx';
import { GlassSelect } from './GlassSelect.tsx';
import { GlassTextarea } from './GlassTextarea.tsx';
import { RichFormatToolbar } from './RichFormatToolbar.tsx';
import { ShadowHtml } from './ShadowHtml.tsx';
import { tr, useI18n } from '../lib/i18n.tsx';

interface ComposerModalProps {
  open: boolean;
  isDark?: boolean;
  aliases: AliasItem[];
  recentContacts?: string[];
  signature?: string;
  initialMode: 'new' | 'reply' | 'forward' | 'draft';
  targetEmail?: EmailRecord | null;
  defaultAliasId?: number | null;
  onClose: () => void;
  onSend: (payload: {
    fromAliasId: number;
    to: Array<{ address: string }>;
    cc: Array<{ address: string }>;
    bcc: Array<{ address: string }>;
    subject: string;
    textBody: string;
    htmlBody: string;
    attachments: Array<{ name: string; content: string }>;
    mode: 'shared' | 'individual';
    draftId?: number;
    inReplyTo?: string;
    referencesHeader?: string;
  }) => Promise<void>;
  onSaveDraft: (payload: {
    draftId?: number;
    fromAliasId: number;
    to: Array<{ address: string }>;
    cc: Array<{ address: string }>;
    bcc: Array<{ address: string }>;
    subject: string;
    textBody: string;
    htmlBody: string;
  }) => Promise<void>;
}

export function ComposerModal({
  open,
  isDark = false,
  aliases,
  recentContacts = [],
  signature = '',
  initialMode,
  targetEmail,
  defaultAliasId,
  onClose,
  onSend,
  onSaveDraft
}: ComposerModalProps) {
  const { lang, t } = useI18n();
  const [fromAliasId, setFromAliasId] = useState<number>(defaultAliasId || aliases[0]?.id || 0);
  const [toList, setToList] = useState<string[]>([]);
  const [toInput, setToInput] = useState('');
  const [ccList, setCcList] = useState<string[]>([]);
  const [ccInput, setCcInput] = useState('');
  const [bccList, setBccList] = useState<string[]>([]);
  const [bccInput, setBccInput] = useState('');
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [attachments, setAttachments] = useState<Array<{ name: string; content: string }>>([]);
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const [sendMode, setSendMode] = useState<'shared' | 'individual'>('shared');
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [richMode, setRichMode] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [cloudTemplates, setCloudTemplates] = useState<ReplyTemplateItem[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const wasOpenRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const dragCounterRef = useRef(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(open, dialogRef);

  useEffect(() => {
    if (!open) return;
    const fetchTemplates = () => {
      void api
        .getReplyTemplates()
        .then((res) => setCloudTemplates(res.templates))
        .catch(() => {});
    };
    fetchTemplates();
    window.addEventListener('starrymail:templates-changed', fetchTemplates);
    return () => window.removeEventListener('starrymail:templates-changed', fetchTemplates);
  }, [open]);

  const requestClose = async () => {
    if (submitting) return;
    const hasUnsaved = Boolean(
      subject.trim() || bodyText.trim() || toList.length > 0 || toInput.trim() || attachments.length > 0
    );
    if (hasUnsaved) {
      const ok = await glassConfirm({
        title: tr(lang, {
          zh: '放弃未保存的内容？',
          'zh-TW': '放棄未儲存的內容？',
          en: 'Discard unsaved draft?',
          ja: '未保存の内容を破棄しますか？',
          ko: '저장하지 않은 내용을 삭제할까요?',
          de: 'Nicht gespeicherten Entwurf verwerfen?',
          fr: 'Abandonner le brouillon non enregistré ?',
          es: '¿Descartar el borrador sin guardar?'
        }),
        message: tr(lang, {
          zh: '关闭后当前未发送的邮件内容将丢失。',
          'zh-TW': '關閉後目前未傳送的郵件內容將遺失。',
          en: 'Unsent content will be lost if you close this composer.',
          ja: '閉じると未送信の内容は失われます。',
          ko: '닫으면 작성 중인 내용이 사라집니다.',
          de: 'Nicht gesendete Inhalte gehen beim Schließen verloren.',
          fr: 'Le contenu non envoyé sera perdu à la fermeture.',
          es: 'El contenido no enviado se perderá al cerrar.'
        }),
        danger: true
      });
      if (!ok) return;
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        void requestClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    setError('');
    setModeMenuOpen(false);
    setTemplateMenuOpen(false);
    setContactsOpen(false);
    setPreviewOpen(false);
    setFullscreen(false);
    setSubmitting(false);
    attachmentsRef.current = [];
    setAttachments([]);

    const ownIds = new Set(aliases.map((a) => a.id));
    const fallbackAlias =
      (defaultAliasId && ownIds.has(defaultAliasId) ? defaultAliasId : 0) ||
      (targetEmail?.aliasId && ownIds.has(targetEmail.aliasId) ? targetEmail.aliasId : 0) ||
      aliases[0]?.id ||
      0;
    setFromAliasId(fallbackAlias);
    const sigBlock = signature.trim() ? `\n\n-- \n${signature.trim()}` : '';

    if (initialMode === 'reply' && targetEmail) {
      const targetAddr =
        targetEmail.direction === 'outbound'
          ? targetEmail.toList?.[0]?.address || targetEmail.fromAddress
          : targetEmail.fromAddress;
      setToList(targetAddr ? [targetAddr] : []);
      setCcList([]);
      setBccList([]);
      setShowCcBcc(false);
      setSubject(/^\s*(re|回复)\s*[:：]/i.test(targetEmail.subject) ? targetEmail.subject : `Re: ${targetEmail.subject}`);
      setBodyText(
        `${sigBlock}\n\n--- ${t('originalQuoteHeader')} (${targetEmail.fromAddress}) ---\n${targetEmail.textBody || targetEmail.snippet}`
      );
    } else if (initialMode === 'forward' && targetEmail) {
      setToList([]);
      setCcList([]);
      setBccList([]);
      setShowCcBcc(false);
      setSubject(/^\s*(fwd?|转发)\s*[:：]/i.test(targetEmail.subject) ? targetEmail.subject : `Fwd: ${targetEmail.subject}`);
      setBodyText(
        `${sigBlock}\n\n--- ${t('forwardQuoteHeader')} (${targetEmail.fromAddress}) ---\n${targetEmail.textBody || targetEmail.snippet}`
      );
    } else if (initialMode === 'draft' && targetEmail) {
      setToList(targetEmail.toList.map((t) => t.address));
      setCcList(targetEmail.ccList.map((t) => t.address));
      setBccList(targetEmail.bccList.map((t) => t.address));
      setShowCcBcc(targetEmail.ccList.length > 0 || targetEmail.bccList.length > 0);
      setSubject(targetEmail.subject);
      setBodyText(targetEmail.textBody);
    } else {
      setToList([]);
      setCcList([]);
      setBccList([]);
      setShowCcBcc(false);
      setSubject('');
      setBodyText(sigBlock);
    }
    setToInput('');
    setCcInput('');
    setBccInput('');
  }, [open, initialMode, targetEmail, defaultAliasId, aliases, signature]);

  useEffect(() => {
    if (!open || aliases.length === 0) return;
    setFromAliasId((prev) => {
      if (prev && aliases.some((a) => a.id === prev)) return prev;
      return (
        (defaultAliasId && aliases.some((a) => a.id === defaultAliasId) ? defaultAliasId : 0) ||
        (targetEmail?.aliasId && aliases.some((a) => a.id === targetEmail.aliasId) ? targetEmail.aliasId : 0) ||
        aliases[0].id
      );
    });
  }, [open, aliases, defaultAliasId, targetEmail?.aliasId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (contactsOpen) setContactsOpen(false);
      else if (templateMenuOpen) setTemplateMenuOpen(false);
      else if (modeMenuOpen) setModeMenuOpen(false);
      else onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, contactsOpen, templateMenuOpen, modeMenuOpen, onClose]);

  if (!open) return null;

  function commitTags(raw: string, list: string[], setter: (next: string[]) => void, clearInput: () => void) {
    const parsed = parseEmailTags(raw);
    if (parsed.length > 0) {
      setter(Array.from(new Set([...list, ...parsed])));
      clearInput();
    }
  }

  function handleRecipientChange(
    nextVal: string,
    list: string[],
    setList: (next: string[]) => void,
    setInput: (val: string) => void
  ) {
    if (/[\s,;，；\n]/.test(nextVal)) {
      const parsed = parseEmailTags(nextVal);
      if (parsed.length > 0) {
        setList(Array.from(new Set([...list, ...parsed])));
        const tail = nextVal.split(/[\s,;，；\n]+/).pop() || '';
        setInput(parseEmailTags(tail).length > 0 ? '' : tail);
        return;
      }
    }
    setInput(nextVal);
  }

  function handleRecipientPaste(
    e: ClipboardEvent<HTMLInputElement>,
    list: string[],
    setList: (next: string[]) => void,
    setInput: (val: string) => void
  ) {
    const text = e.clipboardData.getData('text');
    const parsed = parseEmailTags(text);
    if (parsed.length > 0) {
      e.preventDefault();
      setList(Array.from(new Set([...list, ...parsed])));
      setInput('');
    }
  }

  async function handleFileSelect(files: File[] | FileList | null) {
    if (!files) return;
    const fileArr = Array.isArray(files) ? files : Array.from(files);
    if (fileArr.length === 0) return;
    const currentAttachments = attachmentsRef.current;
    if (currentAttachments.length + fileArr.length > 10) {
      setError(
        tr(lang, {
          zh: '单封邮件最多添加 10 个附件',
          'zh-TW': '單封郵件最多新增 10 個附件',
          en: 'Up to 10 attachments per email',
          ja: '1通につき添付ファイルは最大10件までです',
          ko: '메일당 최대 10개의 파일만 첨부할 수 있습니다',
          de: 'Maximal 10 Anhänge pro E-Mail',
          fr: '10 pièces jointes maximum par e-mail',
          es: 'Máximo 10 adjuntos por correo'
        })
      );
      return;
    }
    // Check raw byte sizes BEFORE reading files into base64 memory
    const existingBytes = currentAttachments.reduce((sum, att) => sum + Math.floor((att.content.length * 3) / 4), 0);
    const incomingBytes = fileArr.reduce((sum, f) => sum + f.size, 0);
    if (existingBytes + incomingBytes > 10 * 1024 * 1024) {
      setError(
        tr(lang, {
          zh: '附件总大小超过 10 MB 上限',
          'zh-TW': '附件總大小超過 10 MB 上限',
          en: 'Total attachment size exceeds the 10 MB limit',
          ja: '添付ファイルの合計サイズが 10 MB を超えています',
          ko: '첨부파일 총 크기가 10 MB 한도를 초과했습니다',
          de: 'Gesamtgröße der Anhänge überschreitet 10 MB',
          fr: 'La taille totale des pièces jointes dépasse 10 Mo',
          es: 'El tamaño total de los adjuntos supera el límite de 10 MB'
        })
      );
      return;
    }
    const loaded = await readFilesAsAttachments(fileArr);
    if (loaded.length === 0) return;
    setAttachments((prev) => {
      const merged = [...prev, ...loaded];
      attachmentsRef.current = merged;
      return merged;
    });
  }

  function formatBodyToHtml(text: string): string {
    return formatSharedBodyToHtml(text, richMode);
  }

  function applyMarkup(prefix: string, suffix = '', placeholder = '') {
    applyMarkdownMarkup(textareaRef.current, bodyText, setBodyText, prefix, suffix, placeholder);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (hasInvalidEmailTokens(toInput) || hasInvalidEmailTokens(ccInput) || hasInvalidEmailTokens(bccInput)) {
      setError(t('enterValidRecipient'));
      return;
    }
    const pendingTo = parseEmailTags(toInput);
    const finalTo = Array.from(new Set([...toList, ...pendingTo]));
    const finalCc = Array.from(new Set([...ccList, ...parseEmailTags(ccInput)]));
    const finalBcc = Array.from(new Set([...bccList, ...parseEmailTags(bccInput)]));

    if (finalTo.length === 0) {
      setError(t('enterValidRecipient'));
      return;
    }

    const inReplyTo =
      (initialMode === 'reply' || initialMode === 'forward') && targetEmail?.externalMessageId
        ? targetEmail.externalMessageId
        : undefined;
    const referencesHeader =
      (initialMode === 'reply' || initialMode === 'forward') && targetEmail
        ? [targetEmail.referencesHeader, targetEmail.externalMessageId].filter(Boolean).join(' ') || undefined
        : undefined;

    setSubmitting(true);
    try {
      await onSend({
        fromAliasId,
        to: finalTo.map((address) => ({ address })),
        cc: finalCc.map((address) => ({ address })),
        bcc: finalBcc.map((address) => ({ address })),
        subject: subject.trim() || t('noSubject'),
        textBody: bodyText,
        htmlBody: formatBodyToHtml(bodyText),
        attachments,
        mode: sendMode,
        draftId: initialMode === 'draft' ? targetEmail?.id : undefined,
        inReplyTo,
        referencesHeader
      });
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, t('sendFailed')));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDraftClick() {
    setError('');
    const finalTo = Array.from(new Set([...toList, ...parseEmailTags(toInput)]));
    const finalCc = Array.from(new Set([...ccList, ...parseEmailTags(ccInput)]));
    const finalBcc = Array.from(new Set([...bccList, ...parseEmailTags(bccInput)]));
    setSubmitting(true);
    try {
      await onSaveDraft({
        draftId: initialMode === 'draft' ? targetEmail?.id : undefined,
        fromAliasId,
        to: finalTo.map((address) => ({ address })),
        cc: finalCc.map((address) => ({ address })),
        bcc: finalBcc.map((address) => ({ address })),
        subject,
        textBody: bodyText,
        htmlBody: formatBodyToHtml(bodyText)
      });
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, t('operationFailed')));
    } finally {
      setSubmitting(false);
    }
  }

  const primaryLabel =
    initialMode === 'reply' ? t('sendReply') : sendMode === 'individual' ? t('sendIndividual') : t('sendMail');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        initialMode === 'reply'
          ? t('replyEmailTitle')
          : initialMode === 'forward'
          ? t('forwardEmailTitle')
          : t('composeNewTitle')
      }
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-md"
    >
      <div
        ref={dialogRef}
        className={`liquid-sheet flex flex-col overflow-hidden transition-all ${
          fullscreen
            ? 'h-full w-full rounded-none'
            : 'h-full sm:h-auto max-h-full sm:max-h-[92vh] w-full max-w-[920px] rounded-none sm:rounded-[24px]'
        }`}
      >
        {/* Title Bar */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-4 sm:px-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
            <span>
              {initialMode === 'reply'
                ? t('replyEmailTitle')
                : initialMode === 'forward'
                ? t('forwardEmailTitle')
                : t('composeNewTitle')}
            </span>
            <span className="hidden sm:inline rounded bg-[var(--surface-chip)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
              Brevo Transactional Engine
            </span>
          </div>
          <button
            type="button"
            onClick={() => void requestClose()}
            aria-label={t('close')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          onDragEnter={(e) => {
            if (!e.dataTransfer?.types?.includes('Files')) return;
            e.preventDefault();
            dragCounterRef.current += 1;
            setIsDraggingFiles(true);
          }}
          onDragOver={(e) => {
            if (!e.dataTransfer?.types?.includes('Files')) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }}
          onDragLeave={(e) => {
            if (!e.dataTransfer?.types?.includes('Files')) return;
            e.preventDefault();
            dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
            if (dragCounterRef.current === 0) setIsDraggingFiles(false);
          }}
          onDrop={(e) => {
            if (!e.dataTransfer?.files?.length) return;
            e.preventDefault();
            dragCounterRef.current = 0;
            setIsDraggingFiles(false);
            void handleFileSelect(Array.from(e.dataTransfer.files));
          }}
          className="relative flex min-h-0 flex-1 flex-col"
        >
          {isDraggingFiles && (
            <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--glass-strong)]/90 backdrop-blur-md">
              <Paperclip className="h-7 w-7 text-[var(--accent)]" />
              <span className="text-sm font-semibold text-[var(--ink)]">
                {tr(lang, {
                  zh: '松开即可添加文件、压缩包或图片附件',
                  'zh-TW': '放開即可新增檔案、壓縮檔或圖片附件',
                  en: 'Drop files, archives, or images to attach',
                  ja: 'ドロップしてファイル・圧縮ファイル・画像を添付',
                  ko: '파일, 압축 파일 또는 이미지를 놓아 첨부하세요',
                  de: 'Dateien, Archive oder Bilder zum Anhängen ablegen',
                  fr: 'Déposez des fichiers, archives ou images à joindre',
                  es: 'Suelta archivos, comprimidos o imágenes para adjuntar'
                })}
              </span>
            </div>
          )}
          <div className="thin-scroll flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {/* From Alias Picker */}
            <div className="flex items-center gap-3 border-b border-[var(--hairline-soft)] pb-2.5">
              <span className="w-14 shrink-0 text-xs font-medium text-[var(--ink-muted)]">{t('senderIdentity')}</span>
              <GlassSelect
                value={String(fromAliasId)}
                onChange={(val) => setFromAliasId(Number(val))}
                ariaLabel={t('selectSenderIdentity')}
                variant="pill"
                className="min-w-0 flex-1"
                leadingIcon={<Mail className="h-3.5 w-3.5" />}
                options={aliases.map((alias) => ({
                  value: String(alias.id),
                  label: alias.address,
                  badge: alias.label || (alias.isPrimary ? 'Primary' : undefined),
                  dotColor: alias.status === 'muted' ? 'amber' : 'emerald',
                  description: alias.status === 'muted' ? t('mutedCanSendDesc') : undefined
                }))}
              />
            </div>

            {/* To Tags */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--hairline-soft)] pb-2.5">
              <span className="w-14 shrink-0 text-xs font-medium text-[var(--ink-muted)]">{t('recipients')}</span>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {toList.map((addr) => (
                  <span
                    key={addr}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent)]"
                  >
                    <span>{addr}</span>
                    <button
                      type="button"
                      aria-label={t('delete')}
                      onClick={() => setToList((prev) => prev.filter((item) => item !== addr))}
                      className="hover:opacity-75 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={toInput}
                  onChange={(e) => handleRecipientChange(e.target.value, toList, setToList, setToInput)}
                  onPaste={(e) => handleRecipientPaste(e, toList, setToList, setToInput)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',' || e.key === ' ' || e.key === ';' || e.key === 'Tab') {
                      if (toInput.trim() && parseEmailTags(toInput).length > 0) {
                        e.preventDefault();
                        commitTags(toInput, toList, setToList, () => setToInput(''));
                      }
                    }
                  }}
                  onBlur={() => commitTags(toInput, toList, setToList, () => setToInput(''))}
                  placeholder={t('addRecipientPlaceholder')}
                  className="h-7 min-w-[160px] flex-1 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
                {parseEmailTags(toInput).length > 0 && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitTags(toInput, toList, setToList, () => setToInput(''));
                    }}
                    className="inline-flex h-6 shrink-0 items-center rounded-md bg-[var(--accent)] px-2 text-[10.5px] font-semibold text-white cursor-pointer"
                  >
                    + {tr(lang, { zh: '添加', 'zh-TW': '新增', en: 'Add', ja: '追加', ko: '추가', de: 'Hinzufügen', fr: 'Ajouter', es: 'Añadir' })}
                  </button>
                )}
              </div>
              <div className="relative flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setContactsOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-chip)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  <Users className="h-3 w-3" />
                  <span>{t('recentContactsBtn')}</span>
                </button>
                {contactsOpen && (
                  <>
                    <div onClick={() => setContactsOpen(false)} className="fixed inset-0 z-10" />
                    <div className="liquid-sheet absolute right-0 top-7 z-20 max-h-52 w-60 overflow-y-auto rounded-xl p-1 text-xs shadow-xl">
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
                              setToList((prev) => Array.from(new Set([...prev, addr])));
                              setContactsOpen(false);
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
                  onClick={() => setShowCcBcc((v) => !v)}
                  className="text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {showCcBcc ? t('hideCcBcc') : t('showCcBcc')}
                </button>
              </div>
            </div>

            {showCcBcc && (
              <>
                <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--hairline-soft)] pb-2.5">
                  <span className="w-14 shrink-0 text-xs font-medium text-[var(--ink-muted)]">{t('ccLabel')}</span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {ccList.map((addr) => (
                      <span
                        key={addr}
                        className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-chip)] px-2 py-0.5 text-xs text-[var(--ink)]"
                      >
                        <span>{addr}</span>
                        <button
                          type="button"
                          aria-label={t('delete')}
                          onClick={() => setCcList((p) => p.filter((x) => x !== addr))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={ccInput}
                      onChange={(e) => handleRecipientChange(e.target.value, ccList, setCcList, setCcInput)}
                      onPaste={(e) => handleRecipientPaste(e, ccList, setCcList, setCcInput)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',' || e.key === ' ' || e.key === ';' || e.key === 'Tab') {
                          if (ccInput.trim() && parseEmailTags(ccInput).length > 0) {
                            e.preventDefault();
                            commitTags(ccInput, ccList, setCcList, () => setCcInput(''));
                          }
                        }
                      }}
                      onBlur={() => commitTags(ccInput, ccList, setCcList, () => setCcInput(''))}
                      placeholder={t('ccPlaceholder')}
                      className="h-7 min-w-[140px] flex-1 bg-transparent text-xs text-[var(--ink)] outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--hairline-soft)] pb-2.5">
                  <span className="w-14 shrink-0 text-xs font-medium text-[var(--ink-muted)]">{t('bccLabel')}</span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {bccList.map((addr) => (
                      <span
                        key={addr}
                        className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-chip)] px-2 py-0.5 text-xs text-[var(--ink)]"
                      >
                        <span>{addr}</span>
                        <button
                          type="button"
                          aria-label={t('delete')}
                          onClick={() => setBccList((p) => p.filter((x) => x !== addr))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={bccInput}
                      onChange={(e) => handleRecipientChange(e.target.value, bccList, setBccList, setBccInput)}
                      onPaste={(e) => handleRecipientPaste(e, bccList, setBccList, setBccInput)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',' || e.key === ' ' || e.key === ';' || e.key === 'Tab') {
                          if (bccInput.trim() && parseEmailTags(bccInput).length > 0) {
                            e.preventDefault();
                            commitTags(bccInput, bccList, setBccList, () => setBccInput(''));
                          }
                        }
                      }}
                      onBlur={() => commitTags(bccInput, bccList, setBccList, () => setBccInput(''))}
                      placeholder={t('bccPlaceholder')}
                      className="h-7 min-w-[140px] flex-1 bg-transparent text-xs text-[var(--ink)] outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Subject */}
            <div className="flex items-center gap-3 border-b border-[var(--hairline-soft)] pb-2.5">
              <span className="w-14 shrink-0 text-xs font-medium text-[var(--ink-muted)]">{t('subjectLabel')}</span>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={t('subjectPlaceholder')}
                className="h-7 flex-1 bg-transparent text-sm font-medium text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
              />
            </div>

            {/* Formatting & Templates Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {richMode ? (
                <RichFormatToolbar
                  onApply={applyMarkup}
                  previewOpen={previewOpen}
                  onTogglePreview={() => setPreviewOpen((v) => !v)}
                  fullscreen={fullscreen}
                  onToggleFullscreen={() => setFullscreen((v) => !v)}
                />
              ) : (
                <div />
              )}

              <div className="relative flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTemplateMenuOpen((v) => !v)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--surface-chip)] px-2 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{t('insertTemplateBtn')}</span>
                </button>
                {templateMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setTemplateMenuOpen(false)} />
                    <div className="liquid-sheet animate-menu-in absolute right-0 top-8 z-30 w-56 rounded-2xl p-1.5 text-xs shadow-xl space-y-1">
                      {cloudTemplates.length > 0 && (
                        <>
                          <div className="px-2.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                            {tr(lang, { zh: '我的云端模板', 'zh-TW': '我的雲端範本', en: 'Cloud Templates', ja: 'クラウドテンプレート', ko: '클라우드 템플릿', de: 'Cloud-Vorlagen', fr: 'Modèles cloud', es: 'Plantillas en la nube' })}
                          </div>
                          {cloudTemplates.map((tpl) => (
                            <button
                              key={`cloud-${tpl.id}`}
                              type="button"
                              onClick={() => {
                                setBodyText((prev) => (prev.trim() ? `${tpl.content}\n\n${prev}` : tpl.content));
                                setTemplateMenuOpen(false);
                              }}
                              className="flex w-full items-center truncate rounded-xl px-2.5 py-1.5 text-left text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                            >
                              <span className="truncate">{tpl.title}</span>
                            </button>
                          ))}
                          <div className="my-1 border-t border-[var(--hairline-soft)]" />
                        </>
                      )}
                      <div className="px-2.5 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        {tr(lang, { zh: '内置常用模板', 'zh-TW': '內建常用範本', en: 'Built-in Templates', ja: '定型テンプレート', ko: '기본 템플릿', de: 'Integrierte Vorlagen', fr: 'Modèles intégrés', es: 'Plantillas integradas' })}
                      </div>
                      {[
                        {
                          label: t('templateOtpReply'),
                          text: tr(lang, {
                            zh: '您好，验证码已收到并完成核验，感谢您的支持！',
                            'zh-TW': '您好，驗證碼已收到並完成核驗，感謝您的支持！',
                            en: 'Hello, the verification code has been received and verified. Thank you!',
                            ja: '認証コードを受領し、確認を完了いたしました。ありがとうございます。',
                            ko: '안녕하세요, 인증 코드를 수령하여 확인을 완료했습니다. 감사합니다!',
                            de: 'Hallo, der Bestätigungscode wurde empfangen und geprüft. Vielen Dank!',
                            fr: 'Bonjour, le code de vérification a bien été reçu et validé. Merci !',
                            es: 'Hola, el código de verificación se ha recibido y validado. ¡Gracias!'
                          })
                        },
                        {
                          label: t('templateConfirm'),
                          text: tr(lang, {
                            zh: '您好，来信已收悉，我们将尽快跟进处理并回复您。',
                            'zh-TW': '您好，來信已收悉，我們將盡快跟進處理並回覆您。',
                            en: 'Hello, we have received your message and will follow up with you shortly.',
                            ja: 'ご連絡ありがとうございます。内容を確認のうえ、順次ご返信いたします。',
                            ko: '안녕하세요, 메일을 잘 받았습니다. 확인 후 신속히 답변드리겠습니다.',
                            de: 'Hallo, wir haben Ihre Nachricht erhalten und melden uns in Kürze bei Ihnen.',
                            fr: 'Bonjour, nous avons bien reçu votre message et reviendrons vers vous rapidement.',
                            es: 'Hola, hemos recibido su mensaje y le responderemos a la brevedad.'
                          })
                        },
                        {
                          label: t('templateFollowup'),
                          text: tr(lang, {
                            zh: '您好，关于此前的沟通事项，请问目前进度如何？期待您的反馈。',
                            'zh-TW': '您好，關於此前的溝通事項，請問目前進度如何？期待您的反饋。',
                            en: 'Hello, just following up on our previous discussion. Could you share an update when convenient?',
                            ja: '先日の件につきまして、その後の進捗はいかがでしょうか。ご確認よろしくお願いいたします。',
                            ko: '안녕하세요, 이전 논의 건의 현재 진행 상황을 공유해 주실 수 있을까요?',
                            de: 'Hallo, ich wollte mich nach dem aktuellen Stand unseres vorherigen Austauschs erkundigen.',
                            fr: 'Bonjour, je me permets de revenir vers vous concernant l’avancement de notre échange précédent.',
                            es: 'Hola, le escribo para consultar el estado actual del tema comentado anteriormente.'
                          })
                        }
                      ].map((tpl) => (
                        <button
                          key={tpl.label}
                          type="button"
                          onClick={() => {
                            setBodyText((prev) => (prev.trim() ? `${tpl.text}\n\n${prev}` : tpl.text));
                            setTemplateMenuOpen(false);
                          }}
                          className="flex w-full items-center rounded-xl px-2.5 py-1.5 text-left text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setRichMode((v) => !v)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--surface-chip)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <FileText className="h-3 w-3" />
                  <span>{richMode ? t('richModeBtn') : t('plainModeBtn')}</span>
                </button>
                {bodyText && (
                  <button
                    type="button"
                    onClick={() => setBodyText('')}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--surface-chip)] px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{t('clearBodyBtn')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Body or Live Preview */}
            {previewOpen && richMode ? (
              <div className="min-h-[240px] rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-4">
                <ShadowHtml html={formatBodyToHtml(bodyText)} isDark={isDark} disableProxy />
              </div>
            ) : (
              <GlassTextarea
                ref={textareaRef}
                rows={fullscreen ? 16 : 10}
                minResizeHeight={220}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                onPaste={(e) => {
                  const files = Array.from(e.clipboardData?.files || []);
                  if (files.length > 0) {
                    e.preventDefault();
                    void handleFileSelect(files);
                  }
                }}
                placeholder={t('bodyPlaceholder')}
                className="w-full min-h-[220px] rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-3 text-sm leading-relaxed text-[var(--ink)] outline-none focus:border-[var(--accent)] placeholder:text-[var(--ink-muted)]"
              />
            )}

            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((att, index) => (
                  <div
                    key={`${att.name}-${index}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--surface-chip)] px-2.5 py-1 text-xs"
                  >
                    <span className="max-w-[180px] truncate font-medium text-[var(--ink)]">{att.name}</span>
                    <span className="shrink-0 tabular-nums text-[10.5px] text-[var(--ink-muted)]">
                      {formatBytes(Math.floor((att.content.length * 3) / 4))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== index))}
                      className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
                {error}
              </div>
            )}
          </div>

          {/* Bottom Bar with Cleanly Separated Send + Mode Dropdown */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline-soft)] bg-[var(--glass-subtle)] px-3.5 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--surface-chip)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer">
                <Paperclip className="h-3.5 w-3.5" />
                <span>{t('addAttachment')}</span>
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files ? Array.from(e.target.files) : [];
                    e.target.value = '';
                    if (picked.length > 0) {
                      void handleFileSelect(picked);
                    }
                  }}
                />
              </label>

              <button
                type="button"
                disabled={submitting}
                onClick={handleDraftClick}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--surface-chip)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{t('saveDraft')}</span>
              </button>
            </div>

            {/* Cleanly Separated Primary Send & Mode Dropdown Buttons */}
            <div className="relative flex items-center gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? t('sendingEllipsis') : primaryLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => setModeMenuOpen((v) => !v)}
                aria-label={t('selectDeliveryMode')}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <ChevronDown className="h-4 w-4" />
              </button>

              {modeMenuOpen && (
                <>
                  <div onClick={() => setModeMenuOpen(false)} className="fixed inset-0 z-10" />
                  <div className="liquid-sheet animate-menu-in absolute right-0 bottom-11 z-20 w-56 rounded-2xl p-1.5 shadow-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        setSendMode('shared');
                        setModeMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                        sendMode === 'shared' ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--glass-hover)]'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{t('sharedSendTitle')}</div>
                        <div className="text-[10.5px] opacity-75">{t('sharedSendDesc')}</div>
                      </div>
                      {sendMode === 'shared' && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSendMode('individual');
                        setModeMenuOpen(false);
                      }}
                      className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                        sendMode === 'individual' ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--glass-hover)]'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{t('individualSendTitle')}</div>
                        <div className="text-[10.5px] opacity-75">{t('individualSendDesc')}</div>
                      </div>
                      {sendMode === 'individual' && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
