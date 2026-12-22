// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge, Point, Rect } from '@schemawerk/core';
import { forcedSide } from './edge-sides';
import { center, direction, normal } from './geometry';
import { crosses } from './label-grid';
import { ObstacleIndex } from './obstacle-index';
import { detourAround, grow } from './route-detour';
import {
  exitPoint,
  finish,
  finishPath,
  routeRelation,
  type Outline,
  type RelationGeometry,
} from './relations';
import { pathOf } from './end-shapes';
import type { RelationLabels, RelationStyle } from './relations';

/**
 * Lige linjer: endepunkterne spredes langs en side, når flere forbindelser rammer samme sted
 * (fx arv fra flere klasser), og en linje, der ville gå gennem et andet element, føres uden om
 * det i få lige stykker (route-detour.ts).
 */

type Side = 'top' | 'right' | 'bottom' | 'left';

/** Mindste afstand mellem endepunkter på samme side, og luften til sidens hjørner. */
const SPACING = 20;
const CORNER = 12;
/** Luft mellem en omvej og elementerne, den går uden om. */
const CLEAR = 14;

const isRect = (o: Outline) => !o.shape || o.shape === 'rect';
const vertical = (side: Side) => side === 'left' || side === 'right';

function sideOf(o: Rect, p: Point): Side {
  const distances: [Side, number][] = [
    ['top', Math.abs(p.y - o.y)],
    ['bottom', Math.abs(p.y - o.y - o.height)],
    ['left', Math.abs(p.x - o.x)],
    ['right', Math.abs(p.x - o.x - o.width)],
  ];
  return distances.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
}

interface End {
  readonly edge: string;
  readonly end: 'source' | 'target';
  readonly node: string;
  readonly side: Side;
  readonly along: number;
  readonly other: number;
}

/** Positionerne spredt med mindst SPACING imellem, så tæt på de ønskede som muligt, inden for [lo, hi]. */
export function spread(wanted: readonly number[], lo: number, hi: number): number[] {
  const n = wanted.length;
  const gap = n > 1 ? Math.min(SPACING, Math.max(0, hi - lo) / (n - 1)) : 0;
  const p = [...wanted];
  for (let i = 1; i < n; i++) p[i] = Math.max(p[i] as number, (p[i - 1] as number) + gap);
  const shift = (wanted.reduce((a, b) => a + b, 0) - p.reduce((a, b) => a + b, 0)) / Math.max(1, n);
  for (let i = 0; i < n; i++) p[i] = (p[i] as number) + shift;
  p[0] = Math.max(p[0] as number, lo);
  for (let i = 1; i < n; i++) p[i] = Math.max(p[i] as number, (p[i - 1] as number) + gap);
  p[n - 1] = Math.min(p[n - 1] as number, hi);
  for (let i = n - 2; i >= 0; i--) p[i] = Math.min(p[i] as number, (p[i + 1] as number) - gap);
  return p;
}

/** Et omrids højst så stort er et punkt (en kolonnes række), ikke en side. */
const POINT_SIZE = 2;

/** Punktet på den side brugeren har valgt, ud for den anden ende (men inden for siden). */
function forcedPoint(o: Rect, side: Side, toward: Point): Point {
  const clamp = (v: number, lo: number, size: number) => Math.min(lo + size, Math.max(lo, v));
  return pointOn(
    o,
    side,
    side === 'left' || side === 'right'
      ? clamp(toward.y, o.y, o.height)
      : clamp(toward.x, o.x, o.width),
  );
}

function pointOn(o: Rect, side: Side, along: number): Point {
  if (side === 'top') return { x: along, y: o.y };
  if (side === 'bottom') return { x: along, y: o.y + o.height };
  return { x: side === 'left' ? o.x : o.x + o.width, y: along };
}

/** Endepunkterne for forbindelserne mellem rektangler, spredt pr. side. */
function spreadEnds(
  edges: readonly DiagramEdge[],
  outlines: ReadonlyMap<string, Outline>,
): Map<string, { source: Point; target: Point }> {
  const groups = new Map<string, End[]>();
  const placedEnds = new Map<string, Partial<Record<'source' | 'target', Point>>>();
  const add = (edge: DiagramEdge, end: 'source' | 'target', own: Outline, other: Outline) => {
    if (own.width <= POINT_SIZE && own.height <= POINT_SIZE) {
      // Et punkt (fx en kolonnes række) er et bestemt sted, ikke en side at sprede langs.
      placedEnds.set(edge.id, { ...placedEnds.get(edge.id), [end]: center(own) });
      return;
    }
    const forced = forcedSide(edge, end);
    const p = forced
      ? forcedPoint(own, forced, center(other))
      : exitPoint(own, center(own), center(other));
    const side = forced ?? sideOf(own, p);
    const node = end === 'source' ? edge.source : edge.target;
    const c = center(other);
    const entry = {
      edge: edge.id,
      end,
      node,
      side,
      along: vertical(side) ? p.y : p.x,
      other: vertical(side) ? c.y : c.x,
    };
    const key = `${node}\u0000${side}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  };
  for (const e of edges) {
    const [s, t] = [outlines.get(e.source), outlines.get(e.target)];
    if (!s || !t || !isRect(s) || !isRect(t)) continue;
    add(e, 'source', s, t);
    add(e, 'target', t, s);
  }
  for (const entries of groups.values()) {
    const first = entries[0] as End;
    const o = outlines.get(first.node) as Outline;
    entries.sort((a, b) => a.along - b.along || a.other - b.other || a.edge.localeCompare(b.edge));
    const [start, length] = vertical(first.side) ? [o.y, o.height] : [o.x, o.width];
    const placed = spread(
      entries.map((e) => e.along),
      start + CORNER,
      start + length - CORNER,
    );
    entries.forEach((e, i) => {
      const point = pointOn(o, e.side, placed[i] ?? e.along);
      placedEnds.set(e.edge, { ...placedEnds.get(e.edge), [e.end]: point });
    });
  }
  const result = new Map<string, { source: Point; target: Point }>();
  for (const [id, ends] of placedEnds)
    if (ends.source && ends.target) result.set(id, { source: ends.source, target: ends.target });
  return result;
}

const covers = (outer: Rect, inner: Rect) =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.width >= inner.x + inner.width &&
  outer.y + outer.height >= inner.y + inner.height;

export interface StraightContext {
  readonly outlines: ReadonlyMap<string, Outline>;
  readonly index: ObstacleIndex;
  readonly passable?: (edge: DiagramEdge) => ReadonlySet<string>;
}

export function straightContext(
  outlines: ReadonlyMap<string, Outline>,
  passable?: (edge: DiagramEdge) => ReadonlySet<string>,
): StraightContext {
  return {
    outlines,
    index: new ObstacleIndex([...outlines], CLEAR),
    ...(passable ? { passable } : {}),
  };
}

const boxOf = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

/**
 * Elementerne et stykke går igennem (med luften `inset` udenom; negativ = lidt inden for kanten),
 * undtagen forbindelsens ender, det den må krydse, og det der omslutter enderne.
 */
function blockersOf(edge: DiagramEdge, ctx: StraightContext, inset: number) {
  const [s, t] = [ctx.outlines.get(edge.source) as Rect, ctx.outlines.get(edge.target) as Rect];
  // Et rækkeanker (`<element>#row:…`) hører til sit element, som ikke er en hindring for linjen.
  const owner = (id: string) => id.split('#row:')[0] as string;
  const open = new Set([
    edge.source,
    edge.target,
    owner(edge.source),
    owner(edge.target),
    ...(ctx.passable?.(edge) ?? []),
  ]);
  return (a: Point, b: Point): Rect[] =>
    ctx.index
      .query(boxOf(a, b), open)
      .filter((r) => !covers(r, s) && !covers(r, t) && crosses({ a, b }, grow(r, inset)));
}

/** Vejen for en lige forbindelse: de spredte ender, eller en omvej uden om elementer. */
export function straightPoints(
  edge: DiagramEdge,
  ends: { source: Point; target: Point },
  ctx: StraightContext,
): Point[] {
  if (blockersOf(edge, ctx, -1)(ends.source, ends.target).length === 0)
    return [ends.source, ends.target];
  const [s, t] = [
    ctx.outlines.get(edge.source) as Outline,
    ctx.outlines.get(edge.target) as Outline,
  ];
  const path = detourAround(center(s), center(t), blockersOf(edge, ctx, CLEAR - 1), CLEAR);
  if (!path || path.length < 3) return [ends.source, ends.target];
  const inner = path.slice(1, -1);
  return [
    exitPoint(s, center(s), inner[0] as Point),
    ...inner,
    exitPoint(t, center(t), inner[inner.length - 1] as Point),
  ];
}

/** En lige relation mellem to givne endepunkter (tekster på linjens øvre side). */
export function straightGeometry(
  style: RelationStyle,
  labels: RelationLabels,
  from: Point,
  to: Point,
): RelationGeometry {
  const forward = direction(from, to);
  const n = normal(forward);
  const side = n.y <= 0 ? n : { x: -n.x, y: -n.y };
  return finish(
    style,
    labels,
    from,
    to,
    (a, b) => pathOf([a, b], false),
    { x: -forward.x, y: -forward.y },
    forward,
    { side },
  );
}

export { spreadEnds };

/**
 * Lægger lige forbindelser: spredte ender og omveje uden om elementer. En forbindelse mellem
 * figurer der ikke er rektangler (ellipser, romber) beholder sin forskydning for parallelle linjer.
 */
export function straightRouter(
  lines: readonly DiagramEdge[],
  outlines: ReadonlyMap<string, Outline>,
  offsets: ReadonlyMap<string, number>,
  passable?: (edge: DiagramEdge) => ReadonlySet<string>,
) {
  const ends = spreadEnds(lines, outlines);
  const context = straightContext(outlines, passable);
  return (
    edge: DiagramEdge,
    style: RelationStyle,
    labels: RelationLabels,
    source: Outline,
    target: Outline,
  ): RelationGeometry => {
    const spread = ends.get(edge.id);
    const plain = routeRelation(source, target, style, labels, {
      offset: spread ? 0 : (offsets.get(edge.id) ?? 0),
    });
    const at = spread ?? { source: plain.sourcePoint, target: plain.targetPoint };
    const points = straightPoints(edge, at, context);
    if (points.length > 2) return finishPath(style, labels, points);
    return spread ? straightGeometry(style, labels, at.source, at.target) : plain;
  };
}
