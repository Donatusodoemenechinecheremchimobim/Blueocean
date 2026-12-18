import React from 'react';

const BG_OCEAN_PHOTO = '/src/assets/images/hero_oceanic_architecture_1795099364980.jpg';

/**
 * Full-bleed Architectural Oceanic Background:
 * Static GPU-promoted backdrop layer (zero per-frame animation behind frosted
 * glass cards) so scrolling and transitions remain silky-smooth at 60-120fps.
 */
export const KineticBackground: React.FC = () => {
  return (
    <div
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none"
      style={{ transform: 'translateZ(0)', contain: 'strict' }}
      aria-hidden="true"
    >
      {/* Architectural Oceanic Background Photograph */}
      <img
        src={BG_OCEAN_PHOTO}
        alt=""
        decoding="async"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-40 dark:opacity-30 scale-[1.03]"
      />

      {/* Luminous Oceanic Atmospheric Veil */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#EDF4FB]/84 via-[#E2EDF8]/76 to-[#D4E4F4]/80 dark:from-[#041224]/88 dark:via-[#071D38]/82 dark:to-[#0A274A]/86 transition-colors duration-300" />

      {/* Subtle Oceanic Blue & Crimson Depth Pools */}
      <div
        className="absolute -top-28 -left-24 w-[65vw] max-w-[820px] h-[65vw] max-h-[820px] rounded-full opacity-75 dark:opacity-55"
        style={{
          background:
            'radial-gradient(circle, rgba(14,114,182,0.20) 0%, rgba(164,198,230,0.10) 48%, transparent 72%)',
        }}
      />
      <div
        className="absolute top-[18%] -right-24 w-[52vw] max-w-[660px] h-[52vw] max-h-[660px] rounded-full opacity-70 dark:opacity-50"
        style={{
          background:
            'radial-gradient(circle, rgba(146,27,45,0.11) 0%, rgba(10,92,153,0.07) 45%, transparent 70%)',
        }}
      />

      {/* Architectural Glass Accent Planes (Static for zero backdrop-blur repaint overhead) */}
      <div
        className="hidden md:block absolute -top-20 -right-24 w-[460px] h-[460px] rounded-[46px] border border-white/50 dark:border-white/12 bg-gradient-to-br from-white/30 via-[#C4DCF2]/16 to-transparent dark:from-[#124B7C]/20 dark:via-[#0A2B52]/12 to-transparent"
        style={{ transform: 'rotate(12deg)' }}
      />

      <div
        className="hidden md:block absolute top-[46%] -left-28 w-[400px] h-[400px] rounded-[42px] border border-[#921B2D]/14 dark:border-[#B8253A]/18 bg-gradient-to-tr from-[#0A5C99]/12 via-white/20 to-transparent dark:from-[#921B2D]/14 dark:via-[#0C3563]/16 to-transparent"
        style={{ transform: 'rotate(-14deg)' }}
      />

      {/* Flowing Oceanic Wave Contour Ribbons */}
      <svg
        className="absolute top-[22%] -left-[6%] w-[112%] h-[340px] opacity-55 dark:opacity-40"
        viewBox="0 0 1440 340"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M0 150C240 85 480 220 720 145C960 70 1200 205 1440 125"
          stroke="#0A5C99"
          strokeOpacity="0.24"
          strokeWidth="1.5"
        />
        <path
          d="M0 205C280 135 510 265 760 195C1010 125 1230 240 1440 175"
          stroke="#921B2D"
          strokeOpacity="0.18"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
};
