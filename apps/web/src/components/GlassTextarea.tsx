import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type TextareaHTMLAttributes
} from 'react';

interface GlassTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  minResizeHeight?: number;
  maxResizeHeight?: number;
  wrapperClassName?: string;
}

export const GlassTextarea = forwardRef<HTMLTextAreaElement, GlassTextareaProps>(function GlassTextarea(
  {
    minResizeHeight = 68,
    maxResizeHeight = 560,
    wrapperClassName = '',
    className = '',
    style,
    disabled,
    rows,
    ...rest
  },
  forwardedRef
) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);
  const [heightPx, setHeightPx] = useState<number | null>(null);

  useImperativeHandle(forwardedRef, () => innerRef.current as HTMLTextAreaElement);

  useEffect(() => {
    setHeightPx(null);
  }, [rows]);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
      cleanupDragRef.current = null;
    };
  }, []);

  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    const el = innerRef.current;
    if (!el) return;
    cleanupDragRef.current?.();
    const startY = e.clientY;
    const startHeight = el.getBoundingClientRect().height;

    const onMove = (ev: PointerEvent) => {
      const next = Math.round(Math.min(maxResizeHeight, Math.max(minResizeHeight, startHeight + (ev.clientY - startY))));
      setHeightPx(next);
    };
    const onEnd = () => {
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

  return (
    <div className={`relative ${wrapperClassName}`}>
      <textarea
        ref={innerRef}
        rows={rows}
        disabled={disabled}
        style={{
          ...style,
          ...(heightPx !== null ? { height: `${heightPx}px` } : {})
        }}
        className={`block resize-none pr-6 pb-4 ${className.replace(/\bthin-scroll\b/g, '')}`}
        {...rest}
      />
      {!disabled && (
        <div
          role="presentation"
          onPointerDown={startResize}
          className="group absolute bottom-1 right-1 flex h-6 w-6 items-end justify-end p-0.5 text-[var(--ink-muted)] opacity-65 transition hover:text-[var(--accent)] hover:opacity-100 cursor-ns-resize touch-none select-none"
        >
          <svg
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
            className="h-3.5 w-3.5"
          >
            <path
              d="M3.2 11.2L11.2 3.2M7.2 11.2L11.2 7.2"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
});
