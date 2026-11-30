// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import { CLEARANCE, OUT, search, type Port, type SearchResult, type Side } from './ortho-search';
import { ObstacleIndex } from './obstacle-index';
import { Hasher, RouteCache } from './route-cache';
import { SegmentUsage } from './route-usage';

/**
 * Ruteplanlægning med rette vinkler uden om noderne.
 *
 * Hver forbindelse søges med A* (se ortho-search.ts) i et udsnit omkring
 * dens to noder; findes ingen vej dér, udvides udsnittet. Første runde vælger
 * sider; derefter fordeles punkterne jævnt, når flere forbindelser rammer samme
 * side af en node, og anden runde lægger de endelige veje (stykker der allerede
 * bruges, gøres dyrere). Søgningerne huskes i en RouteCache, så kun forbindelser
 * hvis udsnit er ændret, beregnes igen.
 */

export { CLEARANCE } from './ortho-search';
export type { Side } from './ortho-search';

export interface OrthoEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
}

type ShapedRect = Rect & { readonly shape?: string };

const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left'];
/** Udsnittets første margen omkring forbindelsens to noder; ganges op, hvis der ingen vej er. */
const MARGIN = 160;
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
function candidatePorts(rect: Rect, other: Rect): Port[] {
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

/** Fjerner punkter der ligger på linje med naboerne, og dubletter. */
export function simplify(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (const p of points) {
    const last = result[result.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    const before = result[result.length - 2];
    if (
      before &&
      last &&
      ((Math.abs(before.x - last.x) < 0.01 && Math.abs(last.x - p.x) < 0.01) ||
        (Math.abs(before.y - last.y) < 0.01 && Math.abs(last.y - p.y) < 0.01))
    ) {
      result[result.length - 1] = p;
      continue;
    }
    result.push(p);
  }
  return result;
}

function boundingBox(rects: readonly Rect[], pad: number): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.width);
    y1 = Math.max(y1, r.y + r.height);
  }
  return { x: x0 - pad, y: y0 - pad, width: x1 - x0 + 2 * pad, height: y1 - y0 + 2 * pad };
}

const covers = (outer: Rect, inner: Rect) =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.width >= inner.x + inner.width &&
  outer.y + outer.height >= inner.y + inner.height;

const NO_PATH = 'none' as const;
type Cached = SearchResult | typeof NO_PATH;

const sharedCache = new RouteCache<Cached>();

/** Tømmer den fælles cache (fx før en måling af et koldt layout). */
export function clearRouteCache(): void {
  sharedCache.clear();
}

/** Alle noder som forhindringer: indeks, samlet omfang og de noder en forbindelse må krydse. */
interface Obstacles {
  readonly index: ObstacleIndex;
  readonly whole: Rect;
  all(open: ReadonlySet<string> | undefined): readonly Rect[];
}

export interface RouteRequest {
  readonly obstacles: Obstacles;
  /** Noder forbindelsen må gå igennem (fx en sammensat tilstand om dens ende). */
  readonly open: ReadonlySet<string> | undefined;
  readonly ends: readonly [Rect, Rect];
  readonly starts: readonly Port[];
  readonly goals: readonly Port[];
  readonly usage: SegmentUsage | null;
}

/** Søger i et udsnit omkring enderne; udvider det, til en vej findes eller alt er med. */
function routeLocally(request: RouteRequest, cache: RouteCache<Cached>): SearchResult | null {
  const { obstacles: everything, open, ends, starts, goals, usage } = request;
  const ports = new Hasher();
  for (const p of [...starts, null, ...goals])
    if (p) ports.text(p.side).numbers(p.point.x, p.point.y);
    else ports.text('>');
  for (let margin = MARGIN; ; margin *= 3) {
    const region = boundingBox(ends, margin);
    const complete = covers(region, everything.whole);
    const obstacles = complete ? everything.all(open) : everything.index.query(region, open);
    const hash = new Hasher().rect(region);
    for (const r of obstacles) hash.rect(r);
    const nearby = usage?.inRegion(region);
    const key = `${ports.digest()}|${hash.digest()}|${obstacles.length}|${nearby?.digest ?? ''}`;
    const found = cache.get(
      key,
      () => search(obstacles, region, starts, goals, nearby?.used ?? []) ?? NO_PATH,
    );
    if (found !== NO_PATH) return found;
    if (complete) return null;
  }
}

interface Chosen {
  readonly start: Port;
  readonly goal: Port;
  readonly straight: boolean;
}

/** Fordeler tilslutningspunkterne pr. side, sorteret efter den anden ende. */
function distributePorts(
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

/**
 * Lægger alle forbindelser med rette vinkler uden om noderne. `passable`
 * angiver noder en forbindelse må gå igennem (fx en sammensat tilstand om
 * dens ende). `cache` er som standard fælles for hele programmet.
 */
export function routeOrthogonalEdges(
  edges: readonly OrthoEdge[],
  rects: ReadonlyMap<string, ShapedRect>,
  passable?: (edge: OrthoEdge) => ReadonlySet<string>,
  cache: RouteCache<Cached> = sharedCache,
): Map<string, Point[]> {
  const all = [...rects.values()];
  const obstacles: Obstacles = {
    index: new ObstacleIndex([...rects], CLEARANCE),
    whole: boundingBox(all, 2 * CLEARANCE),
    all: (open) => (open ? [...rects].filter(([id]) => !open.has(id)).map(([, r]) => r) : all),
  };
  const openFor = (edge: OrthoEdge) => {
    const open = passable?.(edge);
    return open && open.size > 0 ? open : undefined;
  };
  const first = new Map<string, Chosen>();
  for (const edge of edges) {
    const source = rects.get(edge.source);
    const target = rects.get(edge.target);
    if (!source || !target) continue;
    const found = routeLocally(
      {
        obstacles,
        open: openFor(edge),
        ends: [source, target],
        starts: candidatePorts(source, target),
        goals: candidatePorts(target, source),
        usage: null,
      },
      cache,
    );
    if (!found) continue;
    const straight = simplify(found.points).length === 2;
    first.set(edge.id, { start: found.start, goal: found.goal, straight });
  }
  const fixed = distributePorts(edges, rects, first);
  const usage = new SegmentUsage();
  const result = new Map<string, Point[]>();
  for (const edge of edges) {
    const ports = fixed.get(edge.id);
    const source = rects.get(edge.source);
    const target = rects.get(edge.target);
    if (!ports?.start || !ports.goal || !source || !target) continue;
    const found = routeLocally(
      {
        obstacles,
        open: openFor(edge),
        ends: [source, target],
        starts: [ports.start],
        goals: [ports.goal],
        usage,
      },
      cache,
    );
    const raw = found ? found.points : [ports.start.point, ports.goal.point];
    // Brug registreres pr. gitterstykke (samme stykker som søgningen ser på).
    for (let i = 1; i < raw.length; i++) usage.add(raw[i - 1] as Point, raw[i] as Point);
    result.set(edge.id, simplify(raw));
  }
  return result;
}

export { RouteCache } from './route-cache';
