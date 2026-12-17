// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, type RefObject } from 'react';

/**
 * Lukker en højreklikmenu ved klik udenfor, ved hjulet udenfor (en lang menu ruller selv), ved
 * skift af vindue og ved ændret vinduesstørrelse.
 */
export function useCloseOutside(menu: RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) onClose();
    };
    const onWheel = (e: WheelEvent) => {
      if (!menu.current?.contains(e.target as Node)) onClose();
    };
    const onBlur = () => onClose();
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onBlur);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onBlur);
    };
  }, [menu, onClose]);
}
