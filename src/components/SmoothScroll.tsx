import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';

/**
 * Hardware-compositor native scroll progress bar.
 * Uses native browser scrolling (off-main-thread compositor) instead of JS
 * wheel hijacking so scrolling stays locked at 60-120fps across desktop & mobile.
 */
export const SmoothScroll: React.FC = () => {
  const { route } = useApp();
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = 'scaleX(0)';
    }
  }, [route]);

  return (
    <div
      className="fixed top-0 inset-x-0 h-[2.5px] z-50 pointer-events-none"
      aria-hidden="true"
    >
      <div
        ref={progressBarRef}
        className="h-full w-full origin-left bg-gradient-to-r from-[#0A5C99] via-[#4BB5F0] to-[#921B2D] will-change-transform"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
};
