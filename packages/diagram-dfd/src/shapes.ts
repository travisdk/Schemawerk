// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ElementData } from './layout';
import { DFD_STYLE } from './measure';

/** Et elements tegning i dets eget koordinatsystem; lærredet og SVG-eksporten bruger den samme. */
export interface ElementShape {
  /** Fladen der fyldes. */
  readonly fill: string;
  /** Stregerne. */
  readonly stroke: string;
  /** Stregen der markerer en kopi af et datalager (Gane & Sarson). */
  readonly mark?: string;
  readonly texts: readonly {
    readonly text: string;
    readonly x: number;
    readonly y: number;
    readonly number?: boolean;
  }[];
}

const box = (w: number, h: number) => `M 0 0 H ${w} V ${h} H 0 Z`;

function rounded(w: number, h: number, r: number): string {
  return `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
}

const circle = (w: number, h: number) =>
  `M 0 ${h / 2} A ${w / 2} ${h / 2} 0 1 0 ${w} ${h / 2} A ${w / 2} ${h / 2} 0 1 0 0 ${h / 2} Z`;

/** Mærket for «har et underdiagram»: et lille kryds i en firkant nederst. */
function decomposedMark(w: number, h: number): string {
  const [x, y] = [w / 2 - 6, h - 24];
  return ` M ${x} ${y} h 12 v 12 h -12 Z M ${x + 3} ${y + 6} h 6 M ${x + 6} ${y + 3} v 6`;
}

const centred = (lines: readonly string[], x: number, middle: number) =>
  lines.map((text, i) => ({ text, x, y: middle + DFD_STYLE.line * (i - (lines.length - 1) / 2) }));

function processShape(d: ElementData, w: number, h: number): ElementShape {
  const mark = d.decomposed ? decomposedMark(w, h) : '';
  if (d.notation === 'yourdon') {
    const path = circle(w, h);
    const number = { text: d.number, x: w / 2, y: 18, number: true };
    return {
      fill: path,
      stroke: path + mark,
      texts: [number, ...centred(d.lines, w / 2, h / 2 + 4)],
    };
  }
  const path = rounded(w, h, DFD_STYLE.radius);
  const top = DFD_STYLE.numberHeight;
  const number = { text: d.number, x: w / 2, y: top / 2 + 1, number: true };
  return {
    fill: path,
    stroke: `${path} M 0 ${top} H ${w}${mark}`,
    texts: [number, ...centred(d.lines, w / 2, top + (h - top) / 2 - (d.decomposed ? 6 : 0))],
  };
}

function storeShape(d: ElementData, w: number, h: number): ElementShape {
  if (d.notation === 'yourdon')
    return {
      fill: box(w, h),
      stroke: `M 0 0 H ${w} M 0 ${h} H ${w}`,
      texts: centred(d.lines, w / 2, h / 2),
    };
  const id = DFD_STYLE.idWidth;
  return {
    ...(d.copy ? { mark: `M ${DFD_STYLE.copyInset} 0 V ${h}` } : {}),
    fill: box(w, h),
    stroke: `M ${w} 0 H 0 V ${h} H ${w} M ${id} 0 V ${h}`,
    texts: [
      { text: d.number, x: id / 2, y: h / 2, number: true },
      ...centred(d.lines, id + (w - id) / 2, h / 2),
    ],
  };
}

export function elementShape(d: ElementData, width: number, height: number): ElementShape {
  if (d.kind === 'process') return processShape(d, width, height);
  if (d.kind === 'store') return storeShape(d, width, height);
  const path = box(width, height);
  return { fill: path, stroke: path, texts: centred(d.lines, width / 2, height / 2) };
}
