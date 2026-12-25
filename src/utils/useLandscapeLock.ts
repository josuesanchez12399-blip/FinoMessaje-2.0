import { useCallback, useEffect, useState } from 'react';

let activeLockCount = 0;
let weEnteredFullscreen = false;

function isMobilePortrait(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth && window.innerWidth <= 960;
}

async function acquireNativeLandscape() {
  try {
    const orient = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };

    if (
      !document.fullscreenElement &&
      isMobilePortrait() &&
      typeof root.requestFullscreen === 'function'
    ) {
      try {
        await root.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        weEnteredFullscreen = true;
      } catch {
        // Browser may block fullscreen without direct user gesture or inside iframe
      }
    }

    if (orient && typeof orient.lock === 'function') {
      try {
        await orient.lock('landscape');
      } catch {
        // Not supported or denied on iOS Safari / desktop / iframe; CSS rotation handles fallback
      }
    }
  } catch {
    // ignore
  }
}

function releaseNativeLandscape() {
  try {
    const orient = screen.orientation as ScreenOrientation & { unlock?: () => void };
    if (orient && typeof orient.unlock === 'function') {
      orient.unlock();
    }
  } catch {
    // ignore
  }

  if (weEnteredFullscreen && document.fullscreenElement) {
    weEnteredFullscreen = false;
    try {
      const p = document.exitFullscreen?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // ignore
    }
  }
}

export function useLandscapeLock(enabled: boolean) {
  const [portrait, setPortrait] = useState<boolean>(() => isMobilePortrait());
  const [rotateEnabled, setRotateEnabled] = useState<boolean>(true);

  useEffect(() => {
    const handleResize = () => setPortrait(isMobilePortrait());
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    activeLockCount += 1;
    document.body.setAttribute('data-game-landscape', '1');
    void acquireNativeLandscape();

    const t = window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 60);

    return () => {
      window.clearTimeout(t);
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        document.body.removeAttribute('data-game-landscape');
        releaseNativeLandscape();
      }
      window.setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 60);
    };
  }, [enabled]);

  const forceCssLandscape = enabled && portrait && rotateEnabled;

  useEffect(() => {
    if (!enabled) return;
    const t = window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 80);
    return () => window.clearTimeout(t);
  }, [enabled, forceCssLandscape]);

  const toggleCssRotation = useCallback(() => {
    setRotateEnabled((prev) => !prev);
  }, []);

  return {
    isPortrait: portrait,
    forceCssLandscape,
    toggleCssRotation,
    landscapeClass: forceCssLandscape ? ' game-force-landscape' : '',
  };
}
