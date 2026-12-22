// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Basisfigurerne (rektangel, ellipse, trekant, stjerne, pil og linje). */
import { circle, polygon, r, star } from './paths';
import type { ShapePart } from './parts';

type PartsFn = (w: number, h: number) => readonly ShapePart[];

const solid = (d: string): ShapePart => ({ d, fill: true });

export const BASIC_PARTS: Readonly<Record<string, PartsFn>> = {
  rectangle: (w, h) => [
    solid(
      polygon([
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ]),
    ),
  ],
  'rounded-rectangle': (w, h) => {
    const rad = Math.min(12, w / 2, h / 2);
    return [
      solid(
        `M${r(rad)} 0 H${r(w - rad)} Q${r(w)} 0 ${r(w)} ${r(rad)} V${r(h - rad)} Q${r(w)} ${r(h)} ${r(w - rad)} ${r(h)} H${r(rad)} Q0 ${r(h)} 0 ${r(h - rad)} V${r(rad)} Q0 0 ${r(rad)} 0 Z`,
      ),
    ];
  },
  ellipse: (w, h) => [solid(circle(w / 2, h / 2, 1, w / 2, h / 2))],
  triangle: (w, h) => [
    solid(
      polygon([
        [w / 2, 0],
        [w, h],
        [0, h],
      ]),
    ),
  ],
  star: (w, h) => [solid(star(w / 2, h / 2, Math.min(w, h) / 2))],
  arrow: (w, h) => {
    const shaft = h * 0.3;
    const head = Math.min(w * 0.4, h);
    const cy = h / 2;
    return [
      solid(
        polygon([
          [0, cy - shaft],
          [w - head, cy - shaft],
          [w - head, 0],
          [w, cy],
          [w - head, h],
          [w - head, cy + shaft],
          [0, cy + shaft],
        ]),
      ),
    ];
  },
  line: (w, h) => [{ d: `M0 ${r(h / 2)} H${r(w)}`, fill: false }],
  text: () => [],
};
