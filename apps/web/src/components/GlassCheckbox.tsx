import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';

interface GlassCheckboxProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  size?: 'sm' | 'md';
  stopPropagation?: boolean;
  className?: string;
}

export function GlassCheckbox({
  id,
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  ariaLabelledBy,
  size = 'md',
  stopPropagation = false,
  className = ''
}: GlassCheckboxProps) {
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (disabled && focused) setFocused(false);
  }, [disabled, focused]);

  const boxSize = size === 'sm' ? 'h-4 w-4 rounded-[6px]' : 'h-[18px] w-[18px] rounded-[6px]';
  const iconSize = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3';

  return (
    <button
      id={id}
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPointerDown={(e) => {
        if (stopPropagation) e.stopPropagation();
      }}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
        if (disabled) return;
        onChange(!checked);
      }}
      className={`relative inline-flex shrink-0 items-center justify-center border transition-all duration-150 ${boxSize} ${
        size === 'sm' ? "before:absolute before:-inset-1.5 before:content-['']" : ''
      } ${
        checked
          ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_3px_10px_-3px_rgba(0,122,255,0.55)]'
          : 'border-[var(--glass-border-strong)] bg-[var(--surface-input)] text-transparent hover:border-[var(--accent)]/60 hover:bg-[var(--glass-hover)]'
      } ${focused ? 'ring-2 ring-[var(--accent)]/30' : ''} ${
        disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <Check className={`${iconSize} stroke-[2.75] transition-transform duration-150 ${checked ? 'scale-100' : 'scale-50'}`} />
    </button>
  );
}
