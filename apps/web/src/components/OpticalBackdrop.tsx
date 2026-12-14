interface OpticalBackdropProps {
  isDark: boolean;
}

/**
 * Low-glare Silver Mist / Glacier Midnight sculptural optical canvas
 * engineered so translucent Liquid Glass pods refract depth without harsh brightness.
 */
export function OpticalBackdrop({ isDark }: OpticalBackdropProps) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none">
      <div
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background: isDark
            ? 'linear-gradient(140deg, #060A12 0%, #0D1627 52%, #070D19 100%)'
            : 'linear-gradient(140deg, #C3D0E1 0%, #D4DFED 50%, #BAC9DE 100%)'
        }}
      />

      <svg
        viewBox="0 0 1600 960"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-95"
      >
        <defs>
          <linearGradient id="ribbonPrimary" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDark ? '#1E40AF' : '#EEF4FC'} stopOpacity={isDark ? '0.30' : '0.62'} />
            <stop offset="50%" stopColor={isDark ? '#0284C7' : '#96BCEF'} stopOpacity={isDark ? '0.22' : '0.50'} />
            <stop offset="100%" stopColor={isDark ? '#0F172A' : '#7BA6E6'} stopOpacity={isDark ? '0.06' : '0.32'} />
          </linearGradient>

          <linearGradient id="ribbonSecondary" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={isDark ? '#38BDF8' : '#F4F7FC'} stopOpacity={isDark ? '0.18' : '0.58'} />
            <stop offset="55%" stopColor={isDark ? '#1D4ED8' : '#B1CBEF'} stopOpacity={isDark ? '0.16' : '0.46'} />
            <stop offset="100%" stopColor={isDark ? '#0B1120' : '#CBD8EC'} stopOpacity="0.14" />
          </linearGradient>

          <radialGradient id="pearlCore" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isDark ? '#3B82F6' : '#F2F6FC'} stopOpacity={isDark ? '0.22' : '0.64'} />
            <stop offset="100%" stopColor={isDark ? '#0B101B' : '#C9D6E8'} stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="260" cy="180" r="460" fill="url(#pearlCore)" />
        <circle cx="1320" cy="760" r="500" fill="url(#pearlCore)" />

        <path
          d="M-120,640 C260,380 560,720 960,460 C1280,250 1460,340 1760,120 L1760,980 L-120,980 Z"
          fill="url(#ribbonPrimary)"
        />

        <path
          d="M-100,190 C320,420 620,80 1040,320 C1340,490 1520,260 1720,420 L1720,0 L-100,0 Z"
          fill="url(#ribbonSecondary)"
        />
      </svg>
    </div>
  );
}
