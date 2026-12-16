// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { CLEARANCE, OUT, type Port, type Side } from './ortho-geometry';

/**
 * Tilslutningspunkter for linjeføringen med rette vinkler: kandidater på
 * hver side af en node, og fordelingen af punkterne, når flere forbindelser
 * rammer samme side.
 */

export interface OrthoEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  /** Kantens data: en gemt side (`sourceSide`/`targetSide`) tvinger linjen ud af den side. */
  readonly data?: Readonly<Record<string, unknown>>;
}

/** Kun den side brugeren har valgt (hvis nogen og mulig); ellers alle kandidater. */
export function onlySide(ports: Port[], wanted: Side | undefined): Port[] {
  const kept = wanted ? ports.filter((p) => p.side === wanted) : ports;
  return kept.length > 0 ? kept : ports;
}

export type ShapedRect = Rect & { readonly shape?: string };

const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left'];
/** Afstand mellem lige forbindelser der ellers ville ligge oven i hinanden. */
const PARALLEL_GAP = 16;

const isVerticalSide = (side: Side) => side === 'left' || side === 'right';

/** Punktet på en side ved en given koordinat langs siden (y for venstre/højre, x for top/bund). */
function portPoint(rect: Rect, side: Side, along: number): Point {
  switch (side) {
    case 'top':
      return { x: along, y: rect.y };
    case 'bottom':
      return { x: along, y: rect.y + rect.height };
    case 'left':
      return { x: rect.x, y: along };
    case 'right':
      return { x: rect.x + rect.width, y: along };
  }
}

const midAlong = (rect: Rect, side: Side) =>
  isVerticalSide(side) ? rect.y + rect.height / 2 : rect.x + rect.width / 2;

function makePort(rect: Rect, side: Side, along: number): Port {
  const point = portPoint(rect, side, along);
  const out = OUT[side];
  return {
    side,
    point,
    stub: { x: point.x + out.x * CLEARANCE, y: point.y + out.y * CLEARANCE },
  };
}

/** Mulige tilslutningspunkter: midt på hver side, og ud for den anden node hvor de overlapper. */
export function candidatePorts(rect: Rect, other: Rect): Port[] {
  const ports = SIDES.map((side) => makePort(rect, side, midAlong(rect, side)));
  const x0 = Math.max(rect.x, other.x) + 8;
  const x1 = Math.min(rect.x + rect.width, other.x + other.width) - 8;
  if (x1 >= x0)
    for (const side of ['top', 'bottom'] as const) ports.push(makePort(rect, side, (x0 + x1) / 2));
  const y0 = Math.max(rect.y, other.y) + 8;
  const y1 = Math.min(rect.y + rect.height, other.y + other.height) - 8;
  if (y1 >= y0)
    for (const side of ['left', 'right'] as const) ports.push(makePort(rect, side, (y0 + y1) / 2));
  return ports;
}

/** Første rundes valg for en forbindelse. */
export interface Chosen {
  readonly start: Port;
  readonly goal: Port;
  readonly straight: boolean;
}

/** Fordeler tilslutningspunkterne pr. side, sorteret efter den anden ende. */
export function distributePorts(
  edges: readonly OrthoEdge[],
  rects: ReadonlyMap<string, ShapedRect>,
  first: ReadonlyMap<string, Chosen>,
): Map<string, { start?: Port; goal?: Port }> {
  interface Entry {
    readonly edge: OrthoEdge;
    readonly end: 'start' | 'goal';
    readonly key: number;
    readonly straight: boolean;
  }
  const bySide = new Map<string, { rect: ShapedRect; side: Side; entries: Entry[] }>();
  for (const edge of edges) {
    const chosen = first.get(edge.id);
    if (!chosen) continue;
    for (const end of ['start', 'goal'] as const) {
      const nodeId = end === 'start' ? edge.source : edge.target;
      const otherId = end === 'start' ? edge.target : edge.source;
      const rect = rects.get(nodeId);
      const other = rects.get(otherId);
      if (!rect || !other) continue;
      const side = chosen[end].side;
      const key = `${nodeId}\u0000${side}`;
      const bucket = bySide.get(key) ?? { rect, side, entries: [] };
      bucket.entries.push({
        edge,
        end,
        key: isVerticalSide(side) ? other.y + other.height / 2 : other.x + other.width / 2,
        straight: chosen.straight,
      });
      bySide.set(key, bucket);
    }
  }
  const fixed = new Map<string, { start?: Port; goal?: Port }>();
  for (const { rect, side, entries } of bySide.values()) {
    entries.sort((a, b) => a.key - b.key || a.edge.id.localeCompare(b.edge.id));
    for (const [id, end, port] of sidePorts(rect, side, entries, first))
      fixed.set(id, { ...fixed.get(id), [end]: port });
  }
  return fixed;
}

/** Punkterne på én side af en node, i samme rækkefølge som `entries`. */
function sidePorts(
  rect: ShapedRect,
  side: Side,
  entries: readonly { edge: OrthoEdge; end: 'start' | 'goal'; straight: boolean }[],
  first: ReadonlyMap<string, Chosen>,
): [string, 'start' | 'goal', Port][] {
  // Runde figurer (ellipser, romber) bruger kun sidens midterste halvdel.
  const round = rect.shape !== undefined && rect.shape !== 'rect';
  const full = isVerticalSide(side) ? rect.height : rect.width;
  const start = (isVerticalSide(side) ? rect.y : rect.x) + (round ? full / 4 : 0);
  const length = round ? full / 2 : full;
  // Lige forbindelser der deler punkt (fx A → B og B → A), lægges side om side;
  // rækkefølgen efter id er den samme i begge ender, så de forbliver lige.
  const along = (p: Point) => (isVerticalSide(side) ? p.y : p.x);
  const shared = new Map<number, string[]>();
  for (const entry of entries) {
    const chosen = first.get(entry.edge.id);
    if (!chosen || !entry.straight || entries.length === 1) continue;
    const key = Math.round(along(chosen[entry.end].point));
    shared.set(key, [...(shared.get(key) ?? []), entry.edge.id]);
  }
  const result: [string, 'start' | 'goal', Port][] = [];
  entries.forEach((entry, i) => {
    const chosen = first.get(entry.edge.id);
    if (!chosen) return;
    let port: Port;
    if (entries.length === 1) port = chosen[entry.end];
    else if (entry.straight) {
      const own = chosen[entry.end];
      const group = [...(shared.get(Math.round(along(own.point))) ?? [])].sort();
      const shift = (group.indexOf(entry.edge.id) - (group.length - 1) / 2) * PARALLEL_GAP;
      port = shift === 0 ? own : makePort(rect, side, along(own.point) + shift);
    } else port = makePort(rect, side, start + ((i + 1) * length) / (entries.length + 1));
    result.push([entry.edge.id, entry.end, port]);
  });
  return result;
}
