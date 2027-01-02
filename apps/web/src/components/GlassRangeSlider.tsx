import { useEffect, useRef } from 'react';

interface GlassRangeSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function GlassRangeSlider({
  value,
  min,
  max,
  step = 1,
  onChange,
  ariaLabel,
  disabled = false,
  className = ''
}: GlassRangeSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);
  const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
  const ratio = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
    };
  }, []);

  function snapAndClamp(raw: number): number {
    const decimals = (String(safeStep).split('.')[1] || '').length;
    const snapped = Math.round((raw - min) / safeStep) * safeStep + min;
    return Number(Math.min(max, Math.max(min, snapped)).toFixed(decimals));
  }

  function updateFromClientX(clientX: number) {
    const el = trackRef.current;
    if (!el || disabled || max <= min) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onChange(snapAndClamp(min + pct * (max - min)));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    e.preventDefault();
    cleanupDragRef.current?.();
    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore if capture unsupported
    }
    updateFromClientX(e.clientX);
    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onEnd = () => {
      try {
        if (targetEl.hasPointerCapture?.(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      cleanupDragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    cleanupDragRef.current = onEnd;
  }

  const bigStep = Math.max(safeStep, Math.round(((max - min) / 10) / safeStep) * safeStep || safeStep);

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={handlePointerDown}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(snapAndClamp(value - safeStep));
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          onChange(snapAndClamp(value + safeStep));
        } else if (e.key === 'PageDown') {
          e.preventDefault();
          onChange(snapAndClamp(value - bigStep));
        } else if (e.key === 'PageUp') {
          e.preventDefault();
          onChange(snapAndClamp(value + bigStep));
        } else if (e.key === 'Home') {
          e.preventDefault();
          onChange(min);
        } else if (e.key === 'End') {
          e.preventDefault();
          onChange(max);
        }
      }}
      className={`relative flex h-8 select-none items-center rounded-full touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <div className="relative h-2 w-full overflow-hidden rounded-full border border-[var(--hairline)] bg-[var(--surface-chip)]">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-75"
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <div
        className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--glass-border-strong)] bg-white shadow-[0_3px_10px_rgba(0,0,0,0.28)] transition-[left] duration-75"
        style={{ left: `${ratio * 100}%` }}
      />
    </div>
  );
}
