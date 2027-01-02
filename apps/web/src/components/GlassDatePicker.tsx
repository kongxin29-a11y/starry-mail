import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { INTL_LOCALES, tr, useI18n } from '../lib/i18n.tsx';

interface GlassDatePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

type CalendarViewMode = 'days' | 'months' | 'years';

const MIN_YEAR = 1950;
const MAX_YEAR = 2100;
const YEAR_OPTIONS = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => MIN_YEAR + i);

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function isValidCalendarDate(year: number, monthIndex: number, day: number): boolean {
  if (year < MIN_YEAR || year > MAX_YEAR || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return false;
  const check = new Date(year, monthIndex, day);
  return check.getFullYear() === year && check.getMonth() === monthIndex && check.getDate() === day;
}

function parseIsoDate(raw: string): { year: number; month: number; day: number } | null {
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return { year, month, day };
}

function parseFlexibleDateInput(raw: string): {
  iso: string;
  year: number;
  month: number;
  day: number;
  isUnambiguousComplete: boolean;
} | null {
  const text = raw.trim();
  if (!text) return null;

  const compact = text.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compact) {
    const year = Number(compact[1]);
    const month = Number(compact[2]) - 1;
    const day = Number(compact[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return { iso: toIsoDate(year, month, day), year, month, day, isUnambiguousComplete: true };
  }

  const sep = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (sep) {
    const year = Number(sep[1]);
    const month = Number(sep[2]) - 1;
    const day = Number(sep[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    const twoDigitDay = sep[3].length === 2;
    return { iso: toIsoDate(year, month, day), year, month, day, isUnambiguousComplete: twoDigitDay };
  }

  return null;
}

function parsePartialYearMonth(raw: string): { year: number; month?: number } | null {
  const text = raw.trim();
  const ymSep = text.match(/^(\d{4})[-/.](\d{1,2})/);
  if (ymSep) {
    const year = Number(ymSep[1]);
    const month = Number(ymSep[2]) - 1;
    if (year >= MIN_YEAR && year <= MAX_YEAR && month >= 0 && month <= 11) return { year, month };
  }
  const ymCompact = text.match(/^(\d{4})(\d{2})/);
  if (ymCompact) {
    const year = Number(ymCompact[1]);
    const month = Number(ymCompact[2]) - 1;
    if (year >= MIN_YEAR && year <= MAX_YEAR && month >= 0 && month <= 11) return { year, month };
  }
  const yOnly = text.match(/^(\d{4})/);
  if (yOnly) {
    const year = Number(yOnly[1]);
    if (year >= MIN_YEAR && year <= MAX_YEAR) return { year };
  }
  return null;
}

export function GlassDatePicker({
  value,
  onChange,
  placeholder,
  ariaLabel,
  disabled = false,
  size = 'md',
  className = ''
}: GlassDatePickerProps) {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('days');
  const [draftText, setDraftText] = useState(value);
  const [invalidInput, setInvalidInput] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const calendarBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const activeYearBtnRef = useRef<HTMLButtonElement | null>(null);
  const dayBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const pendingFocusIsoRef = useRef<string | null>(null);
  const lastWheelAtRef = useRef(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);

  useEffect(() => {
    setDraftText(value);
    setInvalidInput(false);
  }, [value]);

  const today = useMemo(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
  }, [open]);

  const parsedSelected = useMemo(() => parseIsoDate(value), [value]);

  const [viewYear, setViewYear] = useState(() => parsedSelected?.year ?? today.year);
  const [viewMonth, setViewMonth] = useState(() => parsedSelected?.month ?? today.month);

  useEffect(() => {
    const targetIso = pendingFocusIsoRef.current;
    if (!targetIso || !open || viewMode !== 'days') return;
    pendingFocusIsoRef.current = null;
    const btn = dayBtnRefs.current.get(targetIso);
    if (btn) btn.focus();
  }, [open, viewMode, viewYear, viewMonth]);

  useEffect(() => {
    if (open) {
      const target = parsedSelected ?? today;
      setViewYear(Math.min(MAX_YEAR, Math.max(MIN_YEAR, target.year)));
      setViewMonth(target.month);
      setViewMode('days');
    }
  }, [open, parsedSelected, today]);

  useEffect(() => {
    if (open && viewMode === 'years') {
      requestAnimationFrame(() => {
        activeYearBtnRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
      });
    }
  }, [open, viewMode]);

  useLayoutEffect(() => {
    if (!open) return;

    function updatePosition() {
      const box = containerRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const menuW = Math.min(288, viewportW - 16);
      const maxMenuH = Math.max(200, viewportH - 16);
      const estimatedH = Math.min(340, maxMenuH);
      const spaceBelow = viewportH - rect.bottom - 10;
      const spaceAbove = rect.top - 10;
      const openUpward = spaceBelow < estimatedH && spaceAbove > spaceBelow;

      let left = rect.left;
      if (left + menuW > viewportW - 8) left = viewportW - menuW - 8;
      if (left < 8) left = 8;

      const style: CSSProperties = {
        position: 'fixed',
        left,
        width: menuW,
        maxHeight: maxMenuH,
        overflowY: 'auto',
        zIndex: 140
      };
      if (openUpward) {
        style.bottom = Math.max(8, viewportH - rect.top + 6);
      } else {
        style.top = Math.max(8, Math.min(viewportH - estimatedH - 8, rect.bottom + 6));
      }
      setMenuStyle(style);
    }

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: PointerEvent) {
      const target = e.target as Node | null;
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        requestAnimationFrame(() => calendarBtnRef.current?.focus());
      }
    }
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [open]);

  const locale = INTL_LOCALES[lang] || 'en-US';

  const yearDisplayLabel = useMemo(() => {
    if (lang === 'zh' || lang === 'zh-TW' || lang === 'ja') return `${viewYear}年`;
    if (lang === 'ko') return `${viewYear}년`;
    return String(viewYear);
  }, [lang, viewYear]);

  const monthDisplayLabel = useMemo(() => {
    return new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(viewYear, viewMonth, 1));
  }, [locale, viewYear, viewMonth]);

  const monthShortNames = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { month: 'short' });
    return Array.from({ length: 12 }, (_, m) => fmt.format(new Date(2024, m, 1)));
  }, [locale]);

  const weekdayHeaders = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 0, 1 + i)));
  }, [locale]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const offset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();
    const cells: Array<{ year: number; month: number; day: number; outside: boolean; disabled: boolean }> = [];

    for (let i = offset - 1; i >= 0; i--) {
      const prevM = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevY = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({
        year: prevY,
        month: prevM,
        day: daysInPrevMonth - i,
        outside: true,
        disabled: prevY < MIN_YEAR || prevY > MAX_YEAR
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        year: viewYear,
        month: viewMonth,
        day: d,
        outside: false,
        disabled: viewYear < MIN_YEAR || viewYear > MAX_YEAR
      });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    const totalTarget = cells.length + trailing < 42 ? cells.length + trailing + 7 : cells.length + trailing;
    let nextD = 1;
    while (cells.length < totalTarget) {
      const nextM = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextY = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({
        year: nextY,
        month: nextM,
        day: nextD++,
        outside: true,
        disabled: nextY < MIN_YEAR || nextY > MAX_YEAR
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  function stepMonth(delta: number) {
    const nextDate = new Date(viewYear, viewMonth + delta, 1);
    const nextYear = nextDate.getFullYear();
    const nextMonth = nextDate.getMonth();
    if (nextYear < MIN_YEAR) {
      setViewYear(MIN_YEAR);
      setViewMonth(0);
      return;
    }
    if (nextYear > MAX_YEAR) {
      setViewYear(MAX_YEAR);
      setViewMonth(11);
      return;
    }
    setViewYear(nextYear);
    setViewMonth(nextMonth);
  }

  function handleThrottledWheel(deltaY: number, fn: (dir: number) => void) {
    if (Math.abs(deltaY) < 4) return;
    const now = Date.now();
    if (now - lastWheelAtRef.current < 80) return;
    lastWheelAtRef.current = now;
    fn(deltaY > 0 ? 1 : -1);
  }

  function handleTextChange(raw: string) {
    setDraftText(raw);
    setInvalidInput(false);
    if (!raw.trim()) {
      if (value) onChange('');
      return;
    }

    const parsed = parseFlexibleDateInput(raw);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      if (parsed.isUnambiguousComplete) {
        if (parsed.iso !== value) onChange(parsed.iso);
        if (/^\d{8}$/.test(raw.trim())) {
          setDraftText(parsed.iso);
        }
      }
      return;
    }

    const partial = parsePartialYearMonth(raw);
    if (partial) {
      setViewYear(partial.year);
      if (typeof partial.month === 'number') setViewMonth(partial.month);
    }
  }

  function commitTextInput() {
    const trimmed = draftText.trim();
    if (!trimmed) {
      setDraftText('');
      setInvalidInput(false);
      if (value) onChange('');
      return;
    }
    const parsed = parseFlexibleDateInput(trimmed);
    if (parsed) {
      setDraftText(parsed.iso);
      setInvalidInput(false);
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      onChange(parsed.iso);
    } else {
      setInvalidInput(true);
      setDraftText(value);
    }
  }

  const todayIso = toIsoDate(today.year, today.month, today.day);
  const heightCls = size === 'sm' ? 'h-9 text-xs' : 'h-10 text-[13px]';
  const defaultPlaceholder = tr(lang, {
    zh: 'YYYY-MM-DD',
    'zh-TW': 'YYYY-MM-DD',
    en: 'YYYY-MM-DD',
    ja: 'YYYY-MM-DD',
    ko: 'YYYY-MM-DD',
    de: 'JJJJ-MM-TT',
    fr: 'AAAA-MM-JJ',
    es: 'AAAA-MM-DD'
  });

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className={`flex w-full items-center gap-1 rounded-xl border bg-[var(--surface-input)] px-3 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20 ${heightCls} ${
          invalidInput
            ? 'border-[var(--danger)] ring-2 ring-[var(--danger)]/20'
            : open
            ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20'
            : 'border-[var(--hairline)]'
        } ${disabled ? 'opacity-50' : ''}`}
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          disabled={disabled}
          value={draftText}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={commitTextInput}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitTextInput();
            }
          }}
          placeholder={placeholder || defaultPlaceholder}
          aria-label={ariaLabel ? `${ariaLabel} (${defaultPlaceholder})` : defaultPlaceholder}
          className="min-w-0 flex-1 bg-transparent font-mono text-[var(--ink)] outline-none placeholder:font-sans placeholder:text-[var(--ink-muted)]"
        />

        {draftText && !disabled && (
          <button
            type="button"
            aria-label={tr(lang, {
              zh: '清除日期',
              'zh-TW': '清除日期',
              en: 'Clear date',
              ja: '日付をクリア',
              ko: '날짜 지우기',
              de: 'Datum löschen',
              fr: 'Effacer la date',
              es: 'Borrar fecha'
            })}
            onClick={() => {
              setDraftText('');
              setInvalidInput(false);
              onChange('');
            }}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          ref={calendarBtnRef}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => !disabled && setOpen((v) => !v)}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--accent)] cursor-pointer disabled:cursor-not-allowed"
        >
          <Calendar className="h-3.5 w-3.5" />
        </button>
      </div>

      {open &&
        menuStyle &&
        createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label={ariaLabel || defaultPlaceholder}
            style={menuStyle}
            className="liquid-sheet animate-menu-in thin-scroll rounded-2xl p-3.5 text-[var(--ink)]"
          >
            <div className="mb-2.5 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onWheel={(e) =>
                    handleThrottledWheel(e.deltaY, (dir) =>
                      setViewYear((y) => Math.min(MAX_YEAR, Math.max(MIN_YEAR, y + dir)))
                    )
                  }
                  onClick={() => setViewMode((m) => (m === 'years' ? 'days' : 'years'))}
                  className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[13px] font-semibold transition cursor-pointer ${
                    viewMode === 'years'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                  }`}
                >
                  <span>{yearDisplayLabel}</span>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
                <button
                  type="button"
                  onWheel={(e) => handleThrottledWheel(e.deltaY, (dir) => stepMonth(dir))}
                  onClick={() => setViewMode((m) => (m === 'months' ? 'days' : 'months'))}
                  className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[13px] font-semibold transition cursor-pointer ${
                    viewMode === 'months'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                  }`}
                >
                  <span>{monthDisplayLabel}</span>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode === 'years' || viewMode === 'months') {
                      setViewYear((y) => Math.max(MIN_YEAR, y - 1));
                    } else {
                      stepMonth(-1);
                    }
                  }}
                  aria-label={tr(lang, {
                    zh: '上一页',
                    'zh-TW': '上一頁',
                    en: 'Previous',
                    ja: '前へ',
                    ko: '이전',
                    de: 'Zurück',
                    fr: 'Précédent',
                    es: 'Anterior'
                  })}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode === 'years' || viewMode === 'months') {
                      setViewYear((y) => Math.min(MAX_YEAR, y + 1));
                    } else {
                      stepMonth(1);
                    }
                  }}
                  aria-label={tr(lang, {
                    zh: '下一页',
                    'zh-TW': '下一頁',
                    en: 'Next',
                    ja: '次へ',
                    ko: '다음',
                    de: 'Weiter',
                    fr: 'Suivant',
                    es: 'Siguiente'
                  })}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {viewMode === 'years' ? (
              <div className="thin-scroll max-h-[196px] overflow-y-auto pr-1">
                <div className="grid grid-cols-3 gap-1.5 py-1 text-center text-xs">
                  {YEAR_OPTIONS.map((yr) => {
                    const isCurrentYear = yr === viewYear;
                    return (
                      <button
                        key={yr}
                        ref={isCurrentYear ? activeYearBtnRef : undefined}
                        type="button"
                        onClick={() => {
                          setViewYear(yr);
                          setViewMode('months');
                        }}
                        className={`h-9 rounded-xl font-medium transition cursor-pointer ${
                          isCurrentYear
                            ? 'bg-[var(--accent)] font-semibold text-white shadow-[0_4px_12px_-3px_rgba(0,122,255,0.55)]'
                            : yr === today.year
                            ? 'border border-[var(--accent)]/60 bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                            : 'text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                        }`}
                      >
                        {yr}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : viewMode === 'months' ? (
              <div
                onWheel={(e) =>
                  handleThrottledWheel(e.deltaY, (dir) =>
                    setViewMonth((m) => {
                      const next = m + dir;
                      if (next < 0) {
                        setViewYear((y) => Math.max(MIN_YEAR, y - 1));
                        return 11;
                      }
                      if (next > 11) {
                        setViewYear((y) => Math.min(MAX_YEAR, y + 1));
                        return 0;
                      }
                      return next;
                    })
                  )
                }
                className="grid grid-cols-3 gap-1.5 py-1 text-center text-xs"
              >
                {monthShortNames.map((label, mIdx) => {
                  const isSelectedMonth = mIdx === viewMonth;
                  return (
                    <button
                      key={mIdx}
                      type="button"
                      onClick={() => {
                        setViewMonth(mIdx);
                        setViewMode('days');
                      }}
                      className={`h-9 rounded-xl font-medium transition cursor-pointer ${
                        isSelectedMonth
                          ? 'bg-[var(--accent)] font-semibold text-white shadow-[0_4px_12px_-3px_rgba(0,122,255,0.55)]'
                          : viewYear === today.year && mIdx === today.month
                          ? 'border border-[var(--accent)]/60 bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                          : 'text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                role="grid"
                aria-label={ariaLabel || defaultPlaceholder}
                onWheel={(e) => handleThrottledWheel(e.deltaY, (dir) => stepMonth(dir))}
              >
                <div role="row" className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--ink-muted)]">
                  {weekdayHeaders.map((w, idx) => (
                    <div key={idx} role="columnheader" className="py-1">
                      {w}
                    </div>
                  ))}
                </div>

                <div className="space-y-1 text-center text-xs">
                  {Array.from({ length: Math.ceil(calendarCells.length / 7) }, (_, weekIdx) => (
                    <div key={weekIdx} role="row" className="grid grid-cols-7 gap-1">
                      {calendarCells.slice(weekIdx * 7, weekIdx * 7 + 7).map((cell) => {
                        const iso = toIsoDate(cell.year, cell.month, cell.day);
                        const isSelected = value === iso;
                        const isToday = iso === todayIso;
                        return (
                          <button
                            key={iso}
                            ref={(el) => {
                              if (el) dayBtnRefs.current.set(iso, el);
                              else dayBtnRefs.current.delete(iso);
                            }}
                            type="button"
                            role="gridcell"
                            disabled={cell.disabled}
                            aria-selected={isSelected}
                            aria-label={iso}
                            onKeyDown={(e) => {
                              let dayDelta = 0;
                              if (e.key === 'ArrowLeft') dayDelta = -1;
                              else if (e.key === 'ArrowRight') dayDelta = 1;
                              else if (e.key === 'ArrowUp') dayDelta = -7;
                              else if (e.key === 'ArrowDown') dayDelta = 7;
                              if (!dayDelta) return;
                              e.preventDefault();
                              const next = new Date(cell.year, cell.month, cell.day + dayDelta);
                              const ny = next.getFullYear();
                              const nm = next.getMonth();
                              const nd = next.getDate();
                              if (ny < MIN_YEAR || ny > MAX_YEAR) return;
                              const nextIso = toIsoDate(ny, nm, nd);
                              if (ny !== viewYear || nm !== viewMonth) {
                                pendingFocusIsoRef.current = nextIso;
                                setViewYear(ny);
                                setViewMonth(nm);
                              } else {
                                dayBtnRefs.current.get(nextIso)?.focus();
                              }
                            }}
                            onClick={() => {
                              if (cell.disabled) return;
                              setDraftText(iso);
                              setInvalidInput(false);
                              onChange(iso);
                              setOpen(false);
                              requestAnimationFrame(() => calendarBtnRef.current?.focus());
                            }}
                            className={`flex h-8 w-full items-center justify-center rounded-xl transition ${
                              cell.disabled
                                ? 'opacity-20 cursor-not-allowed'
                                : isSelected
                                ? 'bg-[var(--accent)] font-semibold text-white shadow-[0_4px_12px_-3px_rgba(0,122,255,0.55)] cursor-pointer'
                                : isToday
                                ? 'border border-[var(--accent)]/60 bg-[var(--accent-soft)] font-semibold text-[var(--accent)] cursor-pointer'
                                : cell.outside
                                ? 'text-[var(--ink-muted)] opacity-45 hover:bg-[var(--glass-hover)] hover:opacity-80 cursor-pointer'
                                : 'text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer'
                            }`}
                          >
                            {cell.day}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-2.5 flex items-center justify-between border-t border-[var(--hairline-soft)] pt-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setDraftText('');
                  setInvalidInput(false);
                  onChange('');
                  setOpen(false);
                  requestAnimationFrame(() => calendarBtnRef.current?.focus());
                }}
                className="rounded-lg px-2.5 py-1 font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
              >
                {tr(lang, {
                  zh: '清除',
                  'zh-TW': '清除',
                  en: 'Clear',
                  ja: 'クリア',
                  ko: '지우기',
                  de: 'Löschen',
                  fr: 'Effacer',
                  es: 'Borrar'
                })}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftText(todayIso);
                  setInvalidInput(false);
                  onChange(todayIso);
                  setOpen(false);
                  requestAnimationFrame(() => calendarBtnRef.current?.focus());
                }}
                className="rounded-lg px-2.5 py-1 font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                {tr(lang, {
                  zh: '今天',
                  'zh-TW': '今天',
                  en: 'Today',
                  ja: '今日',
                  ko: '오늘',
                  de: 'Heute',
                  fr: 'Aujourd’hui',
                  es: 'Hoy'
                })}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
