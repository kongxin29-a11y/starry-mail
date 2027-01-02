import { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 34, className = '' }: BrandLogoProps) {
  const id = useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="StarryMail"
      role="img"
    >
      <defs>
        <linearGradient id={`${id}-bg`} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E8EFF" />
          <stop offset="100%" stopColor="#005AD6" />
        </linearGradient>
        <linearGradient id={`${id}-rim`} x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.4} />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity={0.12} />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.22} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${id}-bg)`} />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="14.25" stroke={`url(#${id}-rim)`} strokeWidth="1.5" />
      <rect x="17" y="16" width="34" height="22" rx="4.5" fill="#FFFFFF" fillOpacity={0.34} />
      <rect x="12.5" y="22.5" width="36.5" height="24" rx="4.75" fill="#FFFFFF" />
      <path
        d="M14.8 25.2 28.9 35.8a3.1 3.1 0 0 0 3.7 0l14.1-10.6"
        stroke="#0A84FF"
        strokeWidth="2.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
