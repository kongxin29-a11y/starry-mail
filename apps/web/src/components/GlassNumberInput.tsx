import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { tr, useI18n } from '../lib/i18n.tsx';

interface GlassNumberInputProps {
  id?: string;
  value: number | string;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
  step?: number;
  allowEmpty?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function GlassNumberInput({
  id,
  value,
  onChange,
  min,
  max,
  step = 1,
  allowEmpty = false,
  placeholder,
  ariaLabel,
  disabled = false,
  size = 'md',
  className = ''
}: GlassNumberInputProps) {
  const { lang } = useI18n();
  const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
  const propStr = value === null || value === undefined ? '' : String(value);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(propStr);

  useEffect(() => {
    if (!focused) {
      setDraft(propStr);
    }
  }, [propStr, focused]);

  const activeStr = focused ? draft : propStr;
  const parsed = activeStr.trim() === '' ? NaN : Number(activeStr);
  const hasNumeric = Number.isFinite(parsed);

  function clamp(num: number): number {
    let next = num;
    if (typeof min === 'number') next = Math.max(min, next);
    if (typeof max === 'number') next = Math.min(max, next);
    return next;
  }

  function handleStep(delta: number) {
    if (disabled) return;
    const decimals = Math.max(
      0,
      (String(safeStep).split('.')[1] || '').length,
      hasNumeric ? (String(parsed).split('.')[1] || '').length : 0
    );
    if (!hasNumeric) {
      const seed = delta > 0 ? (typeof min === 'number' ? min : 1) : typeof min === 'number' ? min : 0;
      const formatted = String(Number(clamp(seed).toFixed(decimals)));
      setDraft(formatted);
      onChange(formatted);
      return;
    }
    const next = String(Number(clamp(parsed + delta).toFixed(decimals)));
    setDraft(next);
    onChange(next);
  }

  function commitDraft(): string {
    const raw = draft.trim();
    if (!raw) {
      if (allowEmpty) {
        setDraft('');
        onChange('');
        return '';
      } else {
        const fallback = typeof min === 'number' ? String(min) : '0';
        setDraft(fallback);
        onChange(fallback);
        return fallback;
      }
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      setDraft(propStr);
      return propStr;
    }
    const clamped = String(clamp(num));
    setDraft(clamped);
    onChange(clamped);
    return clamped;
  }

  const atMin = hasNumeric && typeof min === 'number' && parsed <= min;
  const atMax = hasNumeric && typeof max === 'number' && parsed >= max;

  const heightCls = size === 'xs' ? 'h-8' : size === 'sm' ? 'h-9' : 'h-10';
  const btnCls = size === 'xs' ? 'w-7' : size === 'sm' ? 'w-8' : 'w-9';
  const textCls = size === 'xs' ? 'text-xs' : 'text-[13px]';

  const decLabel = tr(lang, {
    zh: '减少',
    'zh-TW': '減少',
    en: 'Decrease',
    ja: '減らす',
    ko: '감소',
    de: 'Verringern',
    fr: 'Diminuer',
    es: 'Disminuir'
  });
  const incLabel = tr(lang, {
    zh: '增加',
    'zh-TW': '增加',
    en: 'Increase',
    ja: '増やす',
    ko: '증가',
    de: 'Erhöhen',
    fr: 'Augmenter',
    es: 'Aumentar'
  });

  return (
    <div
      className={`inline-flex items-stretch overflow-hidden rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20 ${heightCls} ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      <button
        type="button"
        disabled={disabled || atMin}
        aria-label={ariaLabel ? `${ariaLabel} (${decLabel})` : decLabel}
        onClick={() => handleStep(-safeStep)}
        className={`flex shrink-0 items-center justify-center border-r border-[var(--hairline-soft)] text-[var(--ink-secondary)] transition hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed ${btnCls}`}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>

      <input
        id={id}
        type="number"
        inputMode={safeStep < 1 ? 'decimal' : 'numeric'}
        min={min}
        max={max}
        step={safeStep}
        disabled={disabled}
        aria-label={ariaLabel}
        value={activeStr}
        placeholder={placeholder}
        onFocus={() => {
          setDraft(propStr);
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
          commitDraft();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const committed = commitDraft();
            if (committed !== propStr) {
              e.preventDefault();
            }
          }
        }}
        onChange={(e) => {
          const nextRaw = e.target.value;
          setDraft(nextRaw);
          if (nextRaw.trim() === '') {
            if (allowEmpty) onChange('');
            return;
          }
          const num = Number(nextRaw);
          if (Number.isFinite(num) && (typeof min !== 'number' || num >= min) && (typeof max !== 'number' || num <= max)) {
            onChange(String(num));
          }
        }}
        className={`glass-number-field min-w-0 flex-1 bg-transparent px-2 text-center font-mono text-[var(--ink)] outline-none placeholder:font-sans placeholder:text-[var(--ink-muted)] ${textCls}`}
      />

      <button
        type="button"
        disabled={disabled || atMax}
        aria-label={ariaLabel ? `${ariaLabel} (${incLabel})` : incLabel}
        onClick={() => handleStep(safeStep)}
        className={`flex shrink-0 items-center justify-center border-l border-[var(--hairline-soft)] text-[var(--ink-secondary)] transition hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed ${btnCls}`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
