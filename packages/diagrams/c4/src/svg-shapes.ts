// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Rect } from '@schemawerk/core';
import { round2 } from '@schemawerk/diagram-common';
import type { Shape } from './constants';
import type { Paint } from './paint';

const CORNER = 8;

/** Containerens form som SVG: almindelig, database (cylinder), kø (kapsel), webbrowser og mobilapp. */
export function shapeSvg(box: Rect, shape: Shape, p: Paint): string {
  const { x, y, width: w, height: h } = box;
  const style = `fill="${p.fill}" stroke="${p.line}" stroke-width="1.5"`;
  const r = (rx: number, extra = '') =>
    `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(w)}" height="${round2(h)}" rx="${round2(rx)}" ${style}/>${extra}`;
  if (shape === 'database') {
    const ry = Math.min(14, h / 6);
    const body = `<path d="M${round2(x)} ${round2(y + ry)} V${round2(y + h - ry)} A${round2(w / 2)} ${round2(ry)} 0 0 0 ${round2(x + w)} ${round2(y + h - ry)} V${round2(y + ry)}" ${style}/>`;
    const top = `<ellipse cx="${round2(x + w / 2)}" cy="${round2(y + ry)}" rx="${round2(w / 2)}" ry="${round2(ry)}" ${style}/>`;
    return body + top;
  }
  if (shape === 'queue') return r(h / 2);
  if (shape === 'browser') {
    const bar = 22;
    return r(
      CORNER,
      `<line x1="${round2(x)}" y1="${round2(y + bar)}" x2="${round2(x + w)}" y2="${round2(y + bar)}" stroke="${p.line}" stroke-width="1.5"/>`,
    );
  }
  if (shape === 'mobile') {
    const bar = `<line x1="${round2(x + w / 2 - 14)}" y1="${round2(y + h - 12)}" x2="${round2(x + w / 2 + 14)}" y2="${round2(y + h - 12)}" stroke="${p.line}" stroke-width="2" stroke-linecap="round"/>`;
    return r(18, bar);
  }
  return r(CORNER);
}
