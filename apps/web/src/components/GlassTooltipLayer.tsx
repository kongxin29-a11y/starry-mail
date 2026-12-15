import { useEffect, useState } from 'react';

interface TooltipState {
  text: string;
  x: number;
  y: number;
  placement: 'top' | 'bottom';
}

export function GlassTooltipLayer() {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  useEffect(() => {
    let showTimer: number | null = null;
    let activeTarget: HTMLElement | null = null;

    const clear = () => {
      if (showTimer !== null) {
        window.clearTimeout(showTimer);
        showTimer = null;
      }
      activeTarget = null;
      setTooltip(null);
    };

    const handleMouseOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        '[data-tooltip], button[aria-label], a[aria-label]'
      );
      if (!target) {
        if (activeTarget) clear();
        return;
      }
      if (target === activeTarget) return;

      const label = target.getAttribute('data-tooltip') || target.getAttribute('aria-label') || '';
      if (!label.trim()) {
        clear();
        return;
      }
      const hasVisibleText = Boolean(target.textContent?.trim());
      if (hasVisibleText && !target.hasAttribute('data-tooltip')) {
        clear();
        return;
      }

      clear();
      activeTarget = target;
      showTimer = window.setTimeout(() => {
        const rect = target.getBoundingClientRect();
        const showBelow = rect.top < 44;
        const x = Math.min(window.innerWidth - 16, Math.max(16, rect.left + rect.width / 2));
        const y = showBelow ? rect.bottom + 8 : rect.top - 8;
        setTooltip({
          text: label,
          x,
          y,
          placement: showBelow ? 'bottom' : 'top'
        });
      }, 180);
    };

    const handleMouseOut = (e: MouseEvent) => {
      if (!activeTarget) return;
      const related = e.relatedTarget as Node | null;
      if (!related || !activeTarget.contains(related)) {
        clear();
      }
    };

    document.addEventListener('mouseover', handleMouseOver);
    document.addEventListener('mouseout', handleMouseOut);
    window.addEventListener('scroll', clear, true);
    window.addEventListener('mousedown', clear, true);

    return () => {
      clear();
      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('mouseout', handleMouseOut);
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('mousedown', clear, true);
    };
  }, []);

  if (!tooltip) return null;

  return (
    <div
      role="tooltip"
      style={{
        left: tooltip.x,
        top: tooltip.y,
        transform: tooltip.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)'
      }}
      className="liquid-sheet pointer-events-none fixed z-[9999] whitespace-nowrap rounded-xl border border-[var(--glass-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] shadow-lg backdrop-blur-xl"
    >
      {tooltip.text}
    </div>
  );
}
