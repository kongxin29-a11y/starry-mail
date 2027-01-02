import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { tr, useI18n } from '../lib/i18n.tsx';

export interface GlassSelectOption<T extends string = string> {
  value: T;
  label: string;
  badge?: string;
  description?: string;
  dotColor?: 'emerald' | 'amber' | 'accent' | 'muted';
  disabled?: boolean;
}

interface GlassSelectProps<T extends string = string> {
  value: T;
  options: Array<GlassSelectOption<T>>;
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  variant?: 'default' | 'pill' | 'chip' | 'embedded';
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  minMenuWidth?: number;
  className?: string;
  leadingIcon?: ReactNode;
  ariaLabel?: string;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  placement: 'bottom' | 'top';
}

const DOT_COLOR_CLASS: Record<NonNullable<GlassSelectOption['dotColor']>, string> = {
  emerald: 'bg-[var(--emerald)]',
  amber: 'bg-[var(--amber)]',
  accent: 'bg-[var(--accent)]',
  muted: 'bg-[var(--ink-muted)] opacity-45'
};

export function GlassSelect<T extends string = string>({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  variant = 'default',
  size = 'md',
  align = 'left',
  minMenuWidth = 156,
  className = '',
  leadingIcon,
  ariaLabel
}: GlassSelectProps<T>) {
  const { lang, t } = useI18n();
  const resolvedPlaceholder = placeholder ?? t('selectPlaceholder');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const activeIndexRef = useRef(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    activeIndexRef.current = activeIndex;
    if (open && activeIndex >= 0) {
      optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex]);

  const selected = options.find((opt) => opt.value === value);

  const updatePosition = useCallback((closeIfOffscreen = false) => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (closeIfOffscreen && (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth)) {
      setOpen(false);
      return;
    }
    const width = Math.max(rect.width, minMenuWidth);
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedMenuHeight = Math.min(252, Math.max(88, options.length * 38 + 14));
    const flipTop = spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight;

    let left = align === 'right' ? rect.right - width : rect.left;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));

    setCoords({
      top: flipTop ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      placement: flipTop ? 'top' : 'bottom'
    });
  }, [align, minMenuWidth, options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    const selectedIdx = options.findIndex((o) => o.value === value && !o.disabled);
    const firstEnabled = options.findIndex((o) => !o.disabled);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : firstEnabled);
    updatePosition(false);
  }, [open, updatePosition, options, value]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (evt: PointerEvent) => {
      const target = evt.target as Node | null;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const moveFocus = (step: 1 | -1 | 'first' | 'last') => {
      const enabledIndices = optionsRef.current
        .map((opt, idx) => (opt.disabled ? -1 : idx))
        .filter((idx) => idx >= 0);
      if (enabledIndices.length === 0) return;
      if (step === 'first') {
        setActiveIndex(enabledIndices[0]);
        return;
      }
      if (step === 'last') {
        setActiveIndex(enabledIndices[enabledIndices.length - 1]);
        return;
      }
      setActiveIndex((prev) => {
        const curPos = enabledIndices.indexOf(prev);
        if (curPos === -1) return step === 1 ? enabledIndices[0] : enabledIndices[enabledIndices.length - 1];
        return enabledIndices[(curPos + step + enabledIndices.length) % enabledIndices.length];
      });
    };

    const handleKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        evt.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (evt.key === 'ArrowDown') {
        evt.preventDefault();
        evt.stopPropagation();
        moveFocus(1);
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault();
        evt.stopPropagation();
        moveFocus(-1);
      } else if (evt.key === 'Home') {
        evt.preventDefault();
        evt.stopPropagation();
        moveFocus('first');
      } else if (evt.key === 'End') {
        evt.preventDefault();
        evt.stopPropagation();
        moveFocus('last');
      } else if (evt.key === 'Enter' || evt.key === ' ') {
        const curIdx = activeIndexRef.current;
        const opt = curIdx >= 0 ? optionsRef.current[curIdx] : undefined;
        if (opt && !opt.disabled) {
          evt.preventDefault();
          evt.stopPropagation();
          onChangeRef.current(opt.value);
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    const handleReposition = () => updatePosition(true);

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const variantClasses = (() => {
    if (variant === 'chip') {
      return 'h-6 rounded-full bg-[var(--glass-subtle)] border border-transparent hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]';
    }
    if (variant === 'embedded') {
      return 'h-10 rounded-none border-0 bg-transparent hover:bg-[var(--glass-hover)] px-2.5 text-xs font-medium text-[var(--ink)]';
    }
    if (variant === 'pill') {
      return `${
        size === 'sm' ? 'h-8 px-3' : 'h-9 px-3.5'
      } rounded-full border border-[var(--glass-border)] bg-[var(--surface-input)] hover:bg-[var(--glass-hover)] text-xs font-medium text-[var(--ink)]`;
    }
    return `${
      size === 'sm' ? 'h-8 rounded-xl px-2.5' : 'h-9 rounded-xl px-3'
    } border border-[var(--glass-border)] bg-[var(--surface-input)] hover:bg-[var(--glass-hover)] text-xs font-medium text-[var(--ink)]`;
  })();

  const menuPortal =
    open && coords
      ? createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              minWidth: coords.width,
              maxWidth: 'calc(100vw - 16px)',
              transform: coords.placement === 'top' ? 'translateY(-100%)' : 'none'
            }}
            className="z-[90]"
          >
            <div className="liquid-sheet animate-menu-in overflow-hidden rounded-2xl p-1.5 shadow-2xl">
              <div className="thin-scroll max-h-[236px] overflow-y-auto space-y-0.5">
                {options.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-[var(--ink-muted)]">
                    {tr(lang, {
                      zh: '暂无可选项',
                      'zh-TW': '暫無可選項',
                      en: 'No options',
                      ja: '選択肢がありません',
                      ko: '선택 항목이 없습니다',
                      de: 'Keine Optionen',
                      fr: 'Aucune option',
                      es: 'Sin opciones'
                    })}
                  </div>
                ) : (
                  options.map((opt, idx) => {
                    const active = opt.value === value;
                    const focused = idx === activeIndex;
                    return (
                      <button
                        key={opt.value}
                        ref={(el) => {
                          optionRefs.current[idx] = el;
                        }}
                        id={`${listboxId}-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        disabled={opt.disabled}
                        onMouseEnter={() => {
                          if (!opt.disabled) setActiveIndex(idx);
                        }}
                        onClick={() => {
                          if (opt.disabled) return;
                          onChange(opt.value);
                          setOpen(false);
                          triggerRef.current?.focus();
                        }}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                            : focused
                            ? 'bg-[var(--glass-hover)] text-[var(--ink)]'
                            : 'text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          {opt.dotColor && (
                            <span className={`h-2 w-2 shrink-0 rounded-full ${DOT_COLOR_CLASS[opt.dotColor]}`} />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="break-all leading-snug">{opt.label}</span>
                              {opt.badge && (
                                <span
                                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                    active
                                      ? 'bg-[var(--accent)] text-white'
                                      : 'bg-[var(--surface-chip)] text-[var(--ink-muted)]'
                                  }`}
                                >
                                  {opt.badge}
                                </span>
                              )}
                            </div>
                            {opt.description && (
                              <div className="mt-0.5 truncate text-[10.5px] font-normal text-[var(--ink-muted)]">
                                {opt.description}
                              </div>
                            )}
                          </div>
                        </div>
                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center justify-between gap-2 transition outline-none cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${variantClasses} ${
          open ? '!border-[var(--accent)] ring-2 ring-[var(--accent-soft)]' : ''
        } ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {leadingIcon && <span className="shrink-0 text-[var(--ink-muted)]">{leadingIcon}</span>}
          {selected?.dotColor && (
            <span className={`h-2 w-2 shrink-0 rounded-full ${DOT_COLOR_CLASS[selected.dotColor]}`} />
          )}
          <span className={`truncate ${selected ? '' : 'text-[var(--ink-muted)]'}`}>
            {selected ? selected.label : resolvedPlaceholder}
          </span>
          {selected?.badge && variant !== 'chip' && (
            <span className="hidden sm:inline-flex shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
              {selected.badge}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--accent)]' : ''
          }`}
        />
      </button>
      {menuPortal}
    </>
  );
}
