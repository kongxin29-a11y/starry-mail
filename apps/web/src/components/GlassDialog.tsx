import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { tr, useI18n } from '../lib/i18n.tsx';

export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

export interface PromptDialogOptions {
  title: string;
  message?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
  isPassword?: boolean;
  initialValue?: string;
}

type PendingRequest =
  | { kind: 'confirm'; options: ConfirmDialogOptions; resolve: (value: boolean) => void }
  | { kind: 'prompt'; options: PromptDialogOptions; resolve: (value: string | null) => void };

const queue: PendingRequest[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

export function glassConfirm(options: string | ConfirmDialogOptions): Promise<boolean> {
  const normalized: ConfirmDialogOptions =
    typeof options === 'string' ? { message: options, danger: true } : options;
  return new Promise<boolean>((resolve) => {
    queue.push({ kind: 'confirm', options: normalized, resolve });
    emit();
  });
}

export function glassPrompt(options: PromptDialogOptions): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    queue.push({ kind: 'prompt', options, resolve });
    emit();
  });
}

export function GlassDialogHost() {
  const { lang } = useI18n();
  const [, setTick] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const dialogRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onUpdate = () => setTick((n) => n + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  const current = queue[0] ?? null;

  useEffect(() => {
    if (!current) {
      const prev = prevFocusedRef.current;
      if (prev && typeof prev.focus === 'function' && prev.isConnected) {
        prev.focus();
      }
      prevFocusedRef.current = null;
      return;
    }
    if (!prevFocusedRef.current && document.activeElement instanceof HTMLElement) {
      prevFocusedRef.current = document.activeElement;
    }
    let timerId = 0;
    if (current.kind === 'prompt') {
      setInputValue(current.options.initialValue || '');
      setShowPassword(false);
      timerId = window.setTimeout(() => inputRef.current?.focus(), 20);
    } else if (current.options.danger !== false) {
      timerId = window.setTimeout(() => cancelBtnRef.current?.focus(), 20);
    } else {
      timerId = window.setTimeout(() => confirmBtnRef.current?.focus(), 20);
    }
    return () => window.clearTimeout(timerId);
  }, [current]);

  function finish(result: boolean | string | null, expected: PendingRequest) {
    if (queue[0] !== expected) return;
    queue.shift();
    setInputValue('');
    setShowPassword(false);
    emit();
    if (expected.kind === 'confirm') {
      expected.resolve(Boolean(result));
    } else {
      expected.resolve(typeof result === 'string' ? result : null);
    }
  }

  function dismiss(expected: PendingRequest) {
    finish(expected.kind === 'confirm' ? false : null, expected);
  }

  useEffect(() => {
    if (!current) return;
    const activeItem = current;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dismiss(activeItem);
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [current]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!current) return;
    if (current.kind === 'confirm') {
      finish(true, current);
    } else {
      finish(inputValue, current);
    }
  }

  if (!current) return null;

  const isConfirm = current.kind === 'confirm';
  const isDanger = isConfirm ? current.options.danger !== false : false;
  const titleText =
    current.options.title ||
    (isConfirm
      ? tr(lang, {
          zh: '请确认操作',
          'zh-TW': '請確認操作',
          en: 'Confirm Action',
          ja: '操作の確認',
          ko: '작업 확인',
          de: 'Aktion bestätigen',
          fr: 'Confirmer l’action',
          es: 'Confirmar acción'
        })
      : '');
  const confirmLabel =
    current.options.confirmText ||
    tr(lang, {
      zh: '确认',
      'zh-TW': '確認',
      en: 'Confirm',
      ja: '確認',
      ko: '확인',
      de: 'Bestätigen',
      fr: 'Confirmer',
      es: 'Confirmar'
    });
  const cancelLabel =
    current.options.cancelText ||
    tr(lang, {
      zh: '取消',
      'zh-TW': '取消',
      en: 'Cancel',
      ja: 'キャンセル',
      ko: '취소',
      de: 'Abbrechen',
      fr: 'Annuler',
      es: 'Cancelar'
    });

  return createPortal(
    <div
      role={isConfirm && isDanger ? 'alertdialog' : 'dialog'}
      aria-modal="true"
      aria-labelledby="glass-dialog-title"
      aria-describedby={current.options.message ? 'glass-dialog-desc' : undefined}
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
    >
      <div
        onClick={() => dismiss(current)}
        className="fixed inset-0 bg-slate-950/35 backdrop-blur-md transition-opacity"
      />
      <form
        ref={dialogRef}
        onSubmit={handleSubmit}
        className="liquid-sheet animate-menu-in relative z-10 w-full max-w-[420px] space-y-4 rounded-[26px] p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
                isConfirm && isDanger
                  ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  : 'bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              {isConfirm ? (
                <AlertTriangle className="h-4.5 w-4.5" />
              ) : (
                <KeyRound className="h-4.5 w-4.5" />
              )}
            </span>
            <h3 id="glass-dialog-title" className="truncate text-[15.5px] font-semibold text-[var(--ink)]">
              {titleText}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => dismiss(current)}
            aria-label={cancelLabel}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {current.options.message && (
          <p id="glass-dialog-desc" className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
            {current.options.message}
          </p>
        )}

        {current.kind === 'prompt' && (
          <div className="flex h-10 items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
            <input
              ref={inputRef}
              type={current.options.isPassword && !showPassword ? 'password' : 'text'}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={current.options.placeholder}
              autoComplete={current.options.isPassword ? 'current-password' : 'off'}
              className="w-full bg-transparent text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
            />
            {current.options.isPassword && (
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword
                    ? tr(lang, { zh: '隐藏密码', 'zh-TW': '隱藏密碼', en: 'Hide password', ja: 'パスワードを隠す', ko: '비밀번호 숨기기', de: 'Passwort verbergen', fr: 'Masquer le mot de passe', es: 'Ocultar contraseña' })
                    : tr(lang, { zh: '显示密码', 'zh-TW': '顯示密碼', en: 'Show password', ja: 'パスワードを表示', ko: '비밀번호 보기', de: 'Passwort anzeigen', fr: 'Afficher le mot de passe', es: 'Mostrar contraseña' })
                }
                className="ml-2 shrink-0 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={() => dismiss(current)}
            className="liquid-pill inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="submit"
            disabled={current.kind === 'prompt' && !inputValue.trim()}
            className={`inline-flex h-9 items-center justify-center rounded-full px-5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-45 cursor-pointer ${
              isConfirm && isDanger ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
