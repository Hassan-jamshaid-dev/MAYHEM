import { useEffect, useState } from 'react';

/**
 * Prefer on-screen controls for coarse pointers / touch / no-hover devices.
 * Fine-pointer desktops stay keyboard-first unless the user forces them on.
 */
export function usePreferTouchControls() {
  const [prefer, setPrefer] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const coarse = window.matchMedia('(pointer: coarse)');
    const noHover = window.matchMedia('(hover: none)');
    const update = () => {
      const touchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setPrefer(coarse.matches || noHover.matches || (touchCapable && window.innerWidth < 1024));
    };

    update();
    coarse.addEventListener('change', update);
    noHover.addEventListener('change', update);
    window.addEventListener('resize', update);
    return () => {
      coarse.removeEventListener('change', update);
      noHover.removeEventListener('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return prefer;
}
