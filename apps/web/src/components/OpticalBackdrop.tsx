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
            ? 'linear-gradient(145deg, #050810 0%, #0A1120 48%, #070C17 100%)'
            : 'linear-gradient(150deg, #C7D6EA 0%, #D6E2F2 48%, #BCCCE2 100%)'
        }}
      />

      {isDark ? (
        <>
          <div
            className="absolute -left-[12%] -top-[18%] h-[62vw] w-[62vw] max-h-[820px] max-w-[820px] rounded-full blur-[110px] transition-opacity duration-500"
            style={{
              background:
                'radial-gradient(circle, rgba(37, 99, 235, 0.24) 0%, rgba(29, 78, 216, 0.08) 45%, transparent 72%)'
            }}
          />
          <div
            className="absolute -right-[8%] -top-[10%] h-[50vw] w-[50vw] max-h-[680px] max-w-[680px] rounded-full blur-[115px] transition-opacity duration-500"
            style={{
              background:
                'radial-gradient(circle, rgba(79, 70, 229, 0.20) 0%, rgba(67, 56, 202, 0.06) 48%, transparent 72%)'
            }}
          />
          <div
            className="absolute -bottom-[22%] left-[22%] h-[56vw] w-[56vw] max-h-[760px] max-w-[760px] rounded-full blur-[125px] transition-opacity duration-500"
            style={{
              background:
                'radial-gradient(circle, rgba(14, 165, 233, 0.16) 0%, rgba(30, 64, 175, 0.06) 50%, transparent 72%)'
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: 'radial-gradient(circle at 50% 45%, transparent 35%, rgba(3, 6, 12, 0.42) 100%)'
            }}
          />
        </>
      ) : (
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
