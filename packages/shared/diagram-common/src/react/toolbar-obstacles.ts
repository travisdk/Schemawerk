// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Box } from '../toolbar-anchor';

/** Alt i lærredet, som en værktøjslinje ikke må dække, og luften omkring det (px). */
const OBSTACLES: readonly (readonly [selector: string, padding: number])[] = [
  // Elementerne selv; luften giver plads til forbindelsesprikkerne på kanten.
  ['.react-flow__node:not(.dmx-pass-through)', 10],
  // Rammer og baner slipper musen igennem; kun deres prikker og kanter kan bruges.
  ['.dmx-connector', 4],
  ['.react-flow__node .dmx-hit', 1],
  ['.react-flow__edges text', 1],
  ['.uml-label-layer text', 1],
  ['.uml-mult-slot', 1],
];

/** Forhindringerne i lærredets egne koordinater (uden zoom og panorering). */
export function toolbarObstacles(toolbar: HTMLElement): Box[] {
  const viewport = toolbar.closest('.react-flow__viewport');
  const canvas = toolbar.closest('.react-flow');
  if (!viewport || !canvas) return [];
  const zoom = new DOMMatrixReadOnly(getComputedStyle(viewport).transform).a || 1;
  const origin = viewport.getBoundingClientRect();
  return OBSTACLES.flatMap(([selector, padding]) =>
    [...canvas.querySelectorAll(selector)].flatMap((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || (el.tagName === 'text' && !el.textContent?.trim())) return [];
      return [
        {
          x: (r.left - origin.left) / zoom - padding,
          y: (r.top - origin.top) / zoom - padding,
          width: r.width / zoom + 2 * padding,
          height: r.height / zoom + 2 * padding,
        },
      ];
    }),
  );
}
