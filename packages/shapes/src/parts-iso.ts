// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** ISO 5807-figurerne (flowchart-symbolerne), tegnet som stier i et felt på w×h. */
import { circle, polygon, r } from './paths';
import type { ShapePart } from './parts';

type PartsFn = (w: number, h: number) => readonly ShapePart[];

const solid = (d: string): ShapePart => ({ d, fill: true });
const line = (d: string): ShapePart => ({ d, fill: false });

export const ISO_PARTS: Readonly<Record<string, PartsFn>> = {
  terminator: (w, h) => {
    const rx = Math.min(h / 2, w / 2);
    const ry = h / 2;
    return [
      solid(
        `M${r(rx)} 0 H${r(w - rx)} A${r(rx)} ${r(ry)} 0 0 1 ${r(w - rx)} ${r(h)} H${r(rx)} A${r(rx)} ${r(ry)} 0 0 1 ${r(rx)} 0 Z`,
      ),
    ];
  },
  process: (w, h) => [
    solid(
      polygon([
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ]),
    ),
  ],
  decision: (w, h) => [
    solid(
      polygon([
        [w / 2, 0],
        [w, h / 2],
        [w / 2, h],
        [0, h / 2],
      ]),
    ),
  ],
  io: (w, h) => {
    const skew = Math.min(w * 0.2, 18);
    return [
      solid(
        polygon([
          [skew, 0],
          [w, 0],
          [w - skew, h],
          [0, h],
        ]),
      ),
    ];
  },
  'predefined-process': (w, h) => {
    const inset = Math.min(8, w / 6);
    return [
      solid(
        polygon([
          [0, 0],
          [w, 0],
          [w, h],
          [0, h],
        ]),
      ),
      line(`M${r(inset)} 0 V${r(h)} M${r(w - inset)} 0 V${r(h)}`),
    ];
  },
  document: (w, h) => [solid(wavyBottom(0, 0, w, h))],
  'multi-document': (w, h) => {
    const off = Math.min(7, h / 8);
    return [
      solid(wavyBottom(off * 2, 0, w - off * 2, h - off * 2)),
      solid(wavyBottom(off, off, w - off * 2, h - off * 2)),
      solid(wavyBottom(0, off * 2, w - off * 2, h - off * 2)),
    ];
  },
  'manual-input': (w, h) => [
    solid(
      polygon([
        [0, h * 0.2],
        [w, 0],
        [w, h],
        [0, h],
      ]),
    ),
  ],
  'manual-operation': (w, h) => [
    solid(
      polygon([
        [0, 0],
        [w, 0],
        [w * 0.8, h],
        [w * 0.2, h],
      ]),
    ),
  ],
  preparation: (w, h) => [
    solid(
      polygon([
        [w * 0.15, 0],
        [w * 0.85, 0],
        [w, h / 2],
        [w * 0.85, h],
        [w * 0.15, h],
        [0, h / 2],
      ]),
    ),
  ],
  'data-store': (w, h) => {
    const bulge = w * 0.1;
    return [
      solid(
        `M${r(bulge)} 0 H${r(w - bulge)} A${r(bulge)} ${r(h / 2)} 0 0 1 ${r(w - bulge)} ${r(h)} H${r(bulge)} A${r(bulge)} ${r(h / 2)} 0 0 1 ${r(bulge)} 0 Z`,
      ),
    ];
  },
  database: (w, h) => {
    const ry = Math.min(h * 0.12, 12);
    return [
      solid(
        `M0 ${r(ry)} A${r(w / 2)} ${r(ry)} 0 0 1 ${r(w)} ${r(ry)} V${r(h - ry)} A${r(w / 2)} ${r(ry)} 0 0 1 0 ${r(h - ry)} Z`,
      ),
      line(`M0 ${r(ry)} A${r(w / 2)} ${r(ry)} 0 0 0 ${r(w)} ${r(ry)}`),
    ];
  },
  connector: (w, h) => [solid(circle(w / 2, h / 2, Math.min(w, h) / 2))],
  'off-page-connector': (w, h) => [
    solid(
      polygon([
        [0, 0],
        [w, 0],
        [w, h * 0.65],
        [w / 2, h],
        [0, h * 0.65],
      ]),
    ),
  ],
  delay: (w, h) => [
    solid(`M0 0 H${r(w / 2)} A${r(w / 2)} ${r(h / 2)} 0 0 1 ${r(w / 2)} ${r(h)} H0 Z`),
  ],
  annotation: (w, h) => [line(`M${r(w * 0.3)} 0 H0 V${r(h)} H${r(w * 0.3)}`)],
};

/** Et dokument: flad top og en bølget bund. */
function wavyBottom(x: number, y: number, w: number, h: number): string {
  const bottom = y + h * 0.8;
  return `M${r(x)} ${r(y)} H${r(x + w)} V${r(bottom)} C${r(x + w * 0.75)} ${r(y + h * 1.02)} ${r(x + w * 0.5)} ${r(bottom - h * 0.25)} ${r(x + w * 0.25)} ${r(bottom + h * 0.02)} S${r(x)} ${r(bottom)} ${r(x)} ${r(bottom)} Z`;
}
