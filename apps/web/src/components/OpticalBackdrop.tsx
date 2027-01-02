interface OpticalBackdropProps {
  isDark: boolean;
}

/**
 * Clean Apple Liquid Glass optical canvas:
 * - Light: Pure luminous daylight ice-silver / pale sky gradient for crisp translucent white glass without visual clutter
 * - Dark: Calm silky midnight aurora for translucent dark glass depth
 */
export function OpticalBackdrop({ isDark }: OpticalBackdropProps) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none">
      {/* Base ambient canvas */}
      <div
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background: isDark
            ? 'linear-gradient(155deg, #090B10 0%, #0C0F16 55%, #090B10 100%)'
            : 'linear-gradient(150deg, #C7D6EA 0%, #D6E2F2 48%, #BCCCE2 100%)'
        }}
      />

      {isDark ? null : (
        <>
          {/* Pure soft white daylight specular sheen & subtle pale-sky edge depth */}
          <div
            className="absolute inset-0 transition-opacity duration-500"
            style={{
              background: [
                'radial-gradient(ellipse 75% 58% at 24% 12%, rgba(255, 255, 255, 0.36) 0%, transparent 72%)',
                'radial-gradient(ellipse 70% 56% at 80% 88%, rgba(148, 184, 232, 0.32) 0%, transparent 74%)'
              ].join(', ')
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: 'radial-gradient(circle at 50% 45%, rgba(255, 255, 255, 0.14) 25%, rgba(130, 152, 184, 0.16) 100%)'
            }}
          />
        </>
      )}
    </div>
  );
}
