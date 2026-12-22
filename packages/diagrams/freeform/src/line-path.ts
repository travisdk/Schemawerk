// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';
import {
  endShape,
  exitPoint,
  round2,
  type EndShape,
  type EndStyle,
  type Outline,
} from '@schemawerk/diagram-common';
import type { EndKind, LineKind } from './constants';

type Side = 'top' | 'right' | 'bottom' | 'left';
const SIDE_DIR: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

/** Hvordan en ende tegnes: figurens navn i linjemotoren. */
const END_STYLE: Record<EndKind, EndStyle> = {
  none: 'none',
  arrow: 'filled-arrow',
  'open-arrow': 'arrow',
  diamond: 'filled-diamond',
  'open-diamond': 'diamond',
  circle: 'circle',
};

export interface LineInput {
  readonly source: Outline;
  readonly target: Outline;
  readonly kind: LineKind;
  /** Knækpunkter mellem enderne. */
  readonly via: readonly Point[];
  /** Fast punkt på kanten (andel af figurens bredde og højde); udeladt: der hvor linjen møder figuren. */
  readonly sourceAt?: Point | undefined;
  readonly targetAt?: Point | undefined;
  readonly sourceEnd: EndKind;
  readonly targetEnd: EndKind;
}

export interface LineGeometry {
  /** Nøglepunkterne: første ende, knækpunkter, anden ende (hvor linjen møder figurerne). */
  readonly keys: readonly Point[];
  /** Linjens sti (slutter ved enderne, så pilespidser ikke stikker ud) og en tæt punktfølge langs den. */
  readonly path: string;
  readonly samples: readonly Point[];
  readonly sourceShape: EndShape;
  readonly targetShape: EndShape;
}

const centerOf = (o: Outline): Point => ({ x: o.x + o.width / 2, y: o.y + o.height / 2 });

/** Siden af en kasse, et punkt på kanten ligger nærmest. */
export function sideOf(o: Outline, p: Point): Side {
  const gaps: [Side, number][] = [
    ['left', Math.abs(p.x - o.x)],
    ['right', Math.abs(p.x - (o.x + o.width))],
    ['top', Math.abs(p.y - o.y)],
    ['bottom', Math.abs(p.y - (o.y + o.height))],
  ];
  return gaps.reduce((best, g) => (g[1] < best[1] ? g : best))[0];
}

/** Et punkt på kanten af en kasse: den nærmeste side, og et fast sidepunkt hvis det er tæt på. */
export function anchorOn(o: Outline, p: Point, snapTo = 10): Point {
  const side = sideOf(o, p);
  const horizontal = side === 'left' || side === 'right';
  const along = horizontal ? (p.y - o.y) / o.height : (p.x - o.x) / o.width;
  const span = horizontal ? o.height : o.width;
  const t = Math.abs(along - 0.5) * span <= snapTo ? 0.5 : Math.min(1, Math.max(0, along));
  if (side === 'left') return { x: 0, y: t };
  if (side === 'right') return { x: 1, y: t };
  return side === 'top' ? { x: t, y: 0 } : { x: t, y: 1 };
}

const pointOn = (o: Outline, at: Point): Point => ({
  x: o.x + at.x * o.width,
  y: o.y + at.y * o.height,
});

function endPoint(o: Outline, at: Point | undefined, toward: Point): { p: Point; side: Side } {
  if (at) {
    const p = pointOn(o, at);
    return { p, side: sideOf(o, p) };
  }
  const p = exitPoint(o, centerOf(o), toward);
  const c = centerOf(o);
  const dx = (toward.x - c.x) / Math.max(1, o.width);
  const dy = (toward.y - c.y) / Math.max(1, o.height);
  const side: Side =
    Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'bottom' : 'top';
  return { p: at ? p : p, side };
}

/** Elbows: hvert knæk er et hjørne; første og sidste stykke følger siden linjen forlader og når. */
function elbows(keys: readonly Point[], startH: boolean, endH: boolean): Point[] {
  const out: Point[] = [keys[0] as Point];
  const h = startH;
  keys.slice(1).forEach((q, i, rest) => {
    const p = out[out.length - 1] as Point;
    if (i < rest.length - 1) {
      out.push(h ? { x: q.x, y: p.y } : { x: p.x, y: q.y }, q);
    } else if (h && endH) {
      const mx = (p.x + q.x) / 2;
      out.push({ x: mx, y: p.y }, { x: mx, y: q.y }, q);
    } else if (!h && !endH) {
      const my = (p.y + q.y) / 2;
      out.push({ x: p.x, y: my }, { x: q.x, y: my }, q);
    } else out.push(h ? { x: q.x, y: p.y } : { x: p.x, y: q.y }, q);
  });
  return out.filter((p, i) => i === 0 || p.x !== out[i - 1]?.x || p.y !== out[i - 1]?.y);
}

const cubic = (a: Point, c1: Point, c2: Point, b: Point, t: number): Point => {
  const u = 1 - t;
  return {
    x: u ** 3 * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * b.x,
    y: u ** 3 * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * b.y,
  };
};

/** Bløde kurver gennem nøglepunkterne; enderne forlader figurerne vinkelret på siden. */
function curves(keys: readonly Point[], dirA: Point, dirB: Point) {
  const segments = keys.slice(1).map((b, i) => {
    const a = keys[i] as Point;
    const before = keys[i - 1] ?? { x: a.x - dirA.x * 60, y: a.y - dirA.y * 60 };
    const after = keys[i + 2] ?? { x: b.x - dirB.x * 60, y: b.y - dirB.y * 60 };
    const reach = Math.hypot(b.x - a.x, b.y - a.y) / 3;
    const first = i === 0;
    const last = i === keys.length - 2;
    const c1 = first
      ? { x: a.x + dirA.x * reach, y: a.y + dirA.y * reach }
      : { x: a.x + (b.x - before.x) / 6, y: a.y + (b.y - before.y) / 6 };
    const c2 = last
      ? { x: b.x + dirB.x * reach, y: b.y + dirB.y * reach }
      : { x: b.x - (after.x - a.x) / 6, y: b.y - (after.y - a.y) / 6 };
    return { a, c1, c2, b };
  });
  const samples = segments.flatMap((s, i) =>
    Array.from({ length: 17 }, (_, k) => cubic(s.a, s.c1, s.c2, s.b, k / 16)).slice(
      i === 0 ? 0 : 1,
    ),
  );
  return { segments, samples };
}

const fmt = (p: Point) => `${round2(p.x)} ${round2(p.y)}`;

const stub = (from: Point, to: Point): Point => {
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
};

/** En buet linje: kurver gennem nøglepunkterne, og enderne tegnet efter kurvens retning. */
function curvedGeometry(
  keys: readonly Point[],
  dirA: Point,
  dirB: Point,
  input: LineInput,
): LineGeometry {
  const { segments, samples } = curves(keys, dirA, dirB);
  const first = segments[0];
  const last = segments[segments.length - 1];
  const a = keys[0] as Point;
  const b = keys[keys.length - 1] as Point;
  const startShape = endShape(
    END_STYLE[input.sourceEnd],
    a,
    first ? stub(first.c1, first.a) : dirA,
  );
  const endShapeB = endShape(END_STYLE[input.targetEnd], b, last ? stub(last.c2, last.b) : dirB);
  const path = segments
    .map((s, i) => {
      const from = i === 0 ? `M ${fmt(startShape.lineEnd)} ` : '';
      const to = i === segments.length - 1 ? endShapeB.lineEnd : s.b;
      return `${from}C ${fmt(s.c1)} ${fmt(s.c2)} ${fmt(to)}`;
    })
    .join(' ');
  return { keys, path, samples, sourceShape: startShape.shape, targetShape: endShapeB.shape };
}

/** Linjens geometri: nøglepunkter, sti og pilespidser for en given slags. */
export function lineGeometry(input: LineInput): LineGeometry {
  const { source, target, via, kind } = input;
  const tc = input.targetAt ? pointOn(target, input.targetAt) : centerOf(target);
  const sc = input.sourceAt ? pointOn(source, input.sourceAt) : centerOf(source);
  const a = endPoint(source, input.sourceAt, via[0] ?? tc);
  const b = endPoint(target, input.targetAt, via[via.length - 1] ?? sc);
  const keys = [a.p, ...via, b.p];
  if (kind === 'curved') return curvedGeometry(keys, SIDE_DIR[a.side], SIDE_DIR[b.side], input);
  const horizontal = (side: Side) => side === 'left' || side === 'right';
  const points =
    kind === 'orthogonal' ? elbows(keys, horizontal(a.side), horizontal(b.side)) : keys.slice();
  // Retningen enderne tegnes i: ud fra figuren langs linjen ind mod spidsen.
  const s = endShape(END_STYLE[input.sourceEnd], a.p, stub(points[1] ?? a.p, a.p));
  const e = endShape(END_STYLE[input.targetEnd], b.p, stub(points[points.length - 2] ?? b.p, b.p));
  const drawn = points.slice();
  drawn[0] = s.lineEnd;
  drawn[drawn.length - 1] = e.lineEnd;
  const path = drawn.map((p, i) => `${i === 0 ? 'M' : 'L'} ${fmt(p)}`).join(' ');
  return {
    keys: kind === 'orthogonal' ? keys : points,
    path,
    samples: points,
    sourceShape: s.shape,
    targetShape: e.shape,
  };
}

/** Punktet en given andel af vejen langs punktfølgen. */
export function pointAlong(samples: readonly Point[], fraction: number): Point {
  const lengths = samples
    .slice(1)
    .map((p, i) => Math.hypot(p.x - (samples[i] as Point).x, p.y - (samples[i] as Point).y));
  const total = lengths.reduce((s, n) => s + n, 0);
  let left = Math.min(1, Math.max(0, fraction)) * total;
  for (const [i, len] of lengths.entries()) {
    const a = samples[i] as Point;
    const b = samples[i + 1] as Point;
    if (left <= len || i === lengths.length - 1) {
      const t = len === 0 ? 0 : Math.min(1, left / len);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    left -= len;
  }
  return samples[0] ?? { x: 0, y: 0 };
}

/** Andelen af længden langs punktfølgen for det nærmeste punkt (til at trække teksten hen ad linjen). */
export function fractionNear(samples: readonly Point[], p: Point): number {
  const lengths = samples
    .slice(1)
    .map((q, i) => Math.hypot(q.x - (samples[i] as Point).x, q.y - (samples[i] as Point).y));
  const total = lengths.reduce((s, n) => s + n, 0) || 1;
  let best = { d: Infinity, at: 0 };
  let run = 0;
  samples.slice(1).forEach((b, i) => {
    const a = samples[i] as Point;
    const len = lengths[i] as number;
    const t =
      len === 0
        ? 0
        : Math.min(
            1,
            Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len)),
          );
    const d = Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y);
    if (d < best.d) best = { d, at: (run + t * len) / total };
    run += len;
  });
  return best.at;
}
