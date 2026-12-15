import { useEffect, useRef, useState, type FormEvent } from 'react';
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
import type { AliasItem, EmailRecord } from '@relay-mail/shared';
import {
  applyMarkdownMarkup,
  escapeHtml,
  formatBodyToHtml as formatSharedBodyToHtml,
  parseEmailTags,
  readFilesAsAttachments
} from '../lib/compose-helpers.ts';
import { GlassSelect } from './GlassSelect.tsx';
import { RichFormatToolbar } from './RichFormatToolbar.tsx';
import { ShadowHtml } from './ShadowHtml.tsx';
import { useI18n } from '../lib/i18n.tsx';

interface ComposerModalProps {
  open: boolean;
  aliases: AliasItem[];
  recentContacts?: string[];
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
  aliases,
  recentContacts = [],
  initialMode,
  targetEmail,
  defaultAliasId,
  onClose,
  onSend,
  onSaveDraft
}: ComposerModalProps) {
  const { t } = useI18n();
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
  const [sendMode, setSendMode] = useState<'shared' | 'individual'>('shared');
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [richMode, setRichMode] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setModeMenuOpen(false);
    setAttachments([]);

    const fallbackAlias = defaultAliasId || targetEmail?.aliasId || aliases[0]?.id || 0;
    setFromAliasId(fallbackAlias);

    if (initialMode === 'reply' && targetEmail) {
      const targetAddr =
        targetEmail.direction === 'outbound'
          ? targetEmail.toList?.[0]?.address || targetEmail.fromAddress
          : targetEmail.fromAddress;
      setToList(targetAddr ? [targetAddr] : []);
      setCcList([]);
      setBccList([]);
      setShowCcBcc(false);
      setSubject(targetEmail.subject.startsWith('Re:') ? targetEmail.subject : `Re: ${targetEmail.subject}`);
      setBodyText(
        `\n\n--- ${t('originalQuoteHeader')} (${targetEmail.fromAddress}) ---\n${targetEmail.textBody || targetEmail.snippet}`
      );
    } else if (initialMode === 'forward' && targetEmail) {
      setToList([]);
      setCcList([]);
      setBccList([]);
      setShowCcBcc(false);
      setSubject(targetEmail.subject.startsWith('Fwd:') ? targetEmail.subject : `Fwd: ${targetEmail.subject}`);
      setBodyText(
        `\n\n--- ${t('forwardQuoteHeader')} (${targetEmail.fromAddress}) ---\n${targetEmail.textBody || targetEmail.snippet}`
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
      setBodyText('');
    }
    setToInput('');
    setCcInput('');
    setBccInput('');
  }, [open, initialMode, targetEmail, defaultAliasId, aliases]);

  if (!open) return null;

  function commitTags(raw: string, list: string[], setter: (next: string[]) => void, clearInput: () => void) {
    const parsed = parseEmailTags(raw);
    if (parsed.length > 0) {
      setter(Array.from(new Set([...list, ...parsed])));
      clearInput();
    }
  }

  async function handleFileSelect(files: FileList | null) {
    const loaded = await readFilesAsAttachments(files);
    if (loaded.length > 0) {
      setAttachments((prev) => [...prev, ...loaded]);
    }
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
    } catch (err: any) {
      setError(err?.message || t('sendFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDraftClick() {
    const finalTo = Array.from(new Set([...toList, ...parseEmailTags(toInput)]));
    setSubmitting(true);
    try {
      await onSaveDraft({
        draftId: initialMode === 'draft' ? targetEmail?.id : undefined,
        fromAliasId,
        to: finalTo.map((address) => ({ address })),
        cc: ccList.map((address) => ({ address })),
        bcc: bccList.map((address) => ({ address })),
        subject,
        textBody: bodyText,
        htmlBody: `<p>${escapeHtml(bodyText)}</p>`
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  const primaryLabel =
    initialMode === 'reply' ? t('sendReply') : sendMode === 'individual' ? t('sendIndividual') : t('sendMail');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/25 p-0 sm:p-4 backdrop-blur-md">
      <div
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
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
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
                  onChange={(e) => setToInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
                      if (toInput.trim()) {
                        e.preventDefault();
                        commitTags(toInput, toList, setToList, () => setToInput(''));
                      }
                    }
                  }}
                  onBlur={() => commitTags(toInput, toList, setToList, () => setToInput(''))}
                  placeholder={t('addRecipientPlaceholder')}
                  className="h-7 min-w-[180px] flex-1 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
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
                        <button type="button" onClick={() => setCcList((p) => p.filter((x) => x !== addr))}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={ccInput}
                      onChange={(e) => setCcInput(e.target.value)}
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
                        <button type="button" onClick={() => setBccList((p) => p.filter((x) => x !== addr))}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={bccInput}
                      onChange={(e) => setBccInput(e.target.value)}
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
                  <div className="liquid-sheet absolute right-0 top-8 z-30 w-44 rounded-xl p-1 text-xs shadow-lg">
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
                          setBodyText((prev) => (prev.trim() ? `${prev}\n\n${tpl.text}` : tpl.text));
                          setTemplateMenuOpen(false);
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
                <ShadowHtml html={formatBodyToHtml(bodyText)} isDark={document.documentElement.classList.contains('dark')} />
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                rows={fullscreen ? 16 : 10}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder={t('bodyPlaceholder')}
                className="w-full min-h-[220px] resize-y rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-3 text-sm leading-relaxed text-[var(--ink)] outline-none focus:border-[var(--accent)] placeholder:text-[var(--ink-muted)]"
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
                    void handleFileSelect(e.target.files);
                    e.target.value = '';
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
