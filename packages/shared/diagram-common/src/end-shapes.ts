// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';
import { add, normal, round2 } from './geometry';

/** Relationers ender: pile, trekanter, romber og crow's foot (ER). */

/** Crow's foot-ender (ER): præcis én, nul eller én, én eller flere, nul eller flere. */
export type CrowsFoot = 'one' | 'zero-or-one' | 'one-or-more' | 'zero-or-more';

/** Hvordan en relations ende tegnes. */
export type EndStyle =
  | 'none'
  | 'arrow'
  | 'filled-arrow'
  | 'triangle'
  | 'diamond'
  | 'filled-diamond'
  | 'circle'
  | CrowsFoot;

export interface EndShape {
  /** SVG-sti for pilespids/rombe ("" for ingen). */
  readonly path: string;
  readonly fill: 'none' | 'background' | 'stroke';
}

const isCrowsFoot = (style: EndStyle): style is CrowsFoot =>
  style === 'one' || style === 'zero-or-one' || style === 'one-or-more' || style === 'zero-or-more';

export function pathOf(points: readonly Point[], close: boolean): string {
  const [first, ...rest] = points;
  if (!first) return '';
  const body = rest.map((p) => `L ${round2(p.x)} ${round2(p.y)}`).join(' ');
  return `M ${round2(first.x)} ${round2(first.y)} ${body}${close ? ' Z' : ''}`;
}

const ARROW = { length: 13, half: 6.5 };
const TRIANGLE = { length: 15, half: 8 };
const DIAMOND = { length: 22, half: 7 };
const CIRCLE_RADIUS = 5;
/** Crow's foot: kløens længde og halve bredde, stregernes halve længde og cirklens radius. */
const CROW = { length: 14, half: 8, bar: 7, radius: 5 };

/** En lille cirkel yderst på linjen; fyldt med baggrunden, og linjen stopper foran den. */
function circleEnd(tip: Point, dir: Point): { shape: EndShape; lineEnd: Point } {
  const r = CIRCLE_RADIUS;
  const n = normal(dir);
  const c = add(tip, dir, -r);
  const left = add(c, n, r);
  const right = add(c, n, -r);
  const arc = `A ${r} ${r} 0 1 0`;
  const path = `M ${round2(left.x)} ${round2(left.y)} ${arc} ${round2(right.x)} ${round2(right.y)} ${arc} ${round2(left.x)} ${round2(left.y)} Z`;
  return { shape: { path, fill: 'background' }, lineEnd: add(tip, dir, -2 * r) };
}

/**
 * Tegner en ende ved spidsen `tip`, hvor `dir` peger fra linjen ind mod spidsen.
 * Returnerer formen og hvor selve linjen skal stoppe.
 */
export function endShape(
  style: EndStyle,
  tip: Point,
  dir: Point,
): { shape: EndShape; lineEnd: Point } {
  if (isCrowsFoot(style))
    return { shape: { path: crowsFootPath(style, tip, dir), fill: 'background' }, lineEnd: tip };
  const n = normal(dir);
  switch (style) {
    case 'arrow': {
      const base = add(tip, dir, -ARROW.length);
      return {
        shape: {
          path: pathOf([add(base, n, ARROW.half), tip, add(base, n, -ARROW.half)], false),
          fill: 'none',
        },
        lineEnd: tip,
      };
    }
    case 'filled-arrow': {
      const base = add(tip, dir, -ARROW.length);
      return {
        shape: {
          path: pathOf(
            [tip, add(base, n, ARROW.half * 0.85), add(base, n, -ARROW.half * 0.85)],
            true,
          ),
          fill: 'stroke',
        },
        lineEnd: base,
      };
    }
    case 'triangle': {
      const base = add(tip, dir, -TRIANGLE.length);
      return {
        shape: {
          path: pathOf([tip, add(base, n, TRIANGLE.half), add(base, n, -TRIANGLE.half)], true),
          fill: 'background',
        },
        lineEnd: base,
      };
    }
    case 'diamond':
    case 'filled-diamond': {
      const mid = add(tip, dir, -DIAMOND.length / 2);
      const back = add(tip, dir, -DIAMOND.length);
      return {
        shape: {
          path: pathOf([tip, add(mid, n, DIAMOND.half), back, add(mid, n, -DIAMOND.half)], true),
          fill: style === 'diamond' ? 'background' : 'stroke',
        },
        lineEnd: back,
      };
    }
    case 'circle':
      return circleEnd(tip, dir);
    default:
      return { shape: { path: '', fill: 'none' }, lineEnd: tip };
  }
}

/**
 * Crow's foot ved spidsen: nærmest noden en klo (mange) eller en streg (én),
 * længere ude en streg (mindst én) eller en cirkel (kan være nul). Linjen går
 * helt ind til noden; cirklen fyldes med baggrunden og dækker linjen.
 */
function crowsFootPath(style: CrowsFoot, tip: Point, dir: Point): string {
  const n = normal(dir);
  const bar = (at: number) => {
    const c = add(tip, dir, -at);
    return pathOf([add(c, n, CROW.bar), add(c, n, -CROW.bar)], false);
  };
  const circle = (at: number) => {
    const c = add(tip, dir, -at);
    const r = CROW.radius;
    const left = add(c, n, r);
    const right = add(c, n, -r);
    const arc = `A ${r} ${r} 0 1 0`;
    return `M ${round2(left.x)} ${round2(left.y)} ${arc} ${round2(right.x)} ${round2(right.y)} ${arc} ${round2(left.x)} ${round2(left.y)} Z`;
  };
  const many = style === 'one-or-more' || style === 'zero-or-more';
  const near = many
    ? (() => {
        const base = add(tip, dir, -CROW.length);
        return [
          pathOf([base, add(tip, n, CROW.half)], false),
          pathOf([base, add(tip, n, -CROW.half)], false),
        ].join(' ');
      })()
    : bar(7);
  const far =
    style === 'zero-or-one' || style === 'zero-or-more'
      ? circle(many ? CROW.length + 7 : 15)
      : bar(many ? CROW.length + 4 : 13);
  return `${near} ${far}`;
}
