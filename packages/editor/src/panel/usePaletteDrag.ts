// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState, type PointerEvent, type RefObject } from 'react';
import type { PaletteItem, Point } from '@schemawerk/core';
import type { CanvasHandle } from '../canvas-types';

/** Klikket efter et træk må ikke tilføje endnu et element. */
function swallowNextClick() {
  const stop = (c: MouseEvent) => c.stopPropagation();
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
}

export interface PaletteDrag {
  readonly item: PaletteItem;
  readonly at: Point;
}

/** Tryk, træk og slip fra paletten: `drag` er elementet under musen, `down` starter trækket. */
export function usePaletteDrag(
  canvas: RefObject<CanvasHandle | null>,
  add: (item: PaletteItem, at: Point) => void,
) {
  const [drag, setDrag] = useState<PaletteDrag | null>(null);
  const down = (item: PaletteItem) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const origin = { x: e.clientX, y: e.clientY };
    let moved = false;
    const move = (m: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - origin.x, m.clientY - origin.y) < 5) return;
      moved = true;
      setDrag({ item, at: { x: m.clientX, y: m.clientY } });
    };
    const up = (u: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(null);
      const at = moved ? canvas.current?.pointAt({ x: u.clientX, y: u.clientY }) : null;
      if (!at) return;
      add(item, at);
      swallowNextClick();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return { drag, down };
}
