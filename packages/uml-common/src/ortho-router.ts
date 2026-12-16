// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';
import {
  candidatePorts,
  distributePorts,
  onlySide,
  type Chosen,
  type OrthoEdge,
  type ShapedRect,
} from './ortho-ports';
import { forcedSide } from './edge-sides';
import { gridLinesFor, isGridSegment } from './ortho-grid';
import { CLEARANCE, search, type Port, type SearchResult } from './ortho-search';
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

export type { OrthoEdge } from './ortho-ports';

/** Udsnittets første margen omkring forbindelsens to noder; ganges op, hvis der ingen vej er. */
const MARGIN = 160;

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

/** Cachen for linjeføringen med rette vinkler (se RouteCache). */
export type OrthoRouteCache = RouteCache<Cached>;

/** En ny, tom cache (fx til tests eller et separat dokument). */
export const createRouteCache = (limit?: number): OrthoRouteCache => new RouteCache<Cached>(limit);

const sharedCache = createRouteCache();

/** Den fælles caches tællere (genbrugte og nye søgninger) og størrelse. */
export function routeCacheStats(): { hits: number; misses: number; size: number } {
  return { hits: sharedCache.hits, misses: sharedCache.misses, size: sharedCache.size };
}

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
function routeLocally(request: RouteRequest, cache: OrthoRouteCache): SearchResult | null {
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
    // Kun brugte stykker der præcis er stykker i dette gitter, kan påvirke søgningen;
    // derfor indgår kun de i nøglen (så fjerne ændringer ikke tvinger en ny søgning).
    const lines = gridLinesFor(obstacles, [...starts, ...goals]);
    const nearby = usage?.inRegion(region, (a, b) => isGridSegment(lines, a, b));
    const key = `${ports.digest()}|${hash.digest()}|${obstacles.length}|${nearby?.digest ?? ''}`;
    const found = cache.get(
      key,
      () => search(obstacles, region, lines, starts, goals, nearby?.used ?? []) ?? NO_PATH,
    );
    if (found !== NO_PATH) return found;
    if (complete) return null;
  }
}

/** Det en runde skal bruge: noderne, forhindringerne og hvordan én forbindelse søges. */
interface Round {
  readonly rects: ReadonlyMap<string, ShapedRect>;
  route(
    edge: OrthoEdge,
    starts: readonly Port[],
    goals: readonly Port[],
    usage: SegmentUsage | null,
  ): SearchResult | null;
}

/** Første runde: vælger sider (og punkter) for hver forbindelse uden hensyn til de andre. */
function chooseSides(edges: readonly OrthoEdge[], round: Round): Map<string, Chosen> {
  const first = new Map<string, Chosen>();
  for (const edge of edges) {
    const source = round.rects.get(edge.source);
    const target = round.rects.get(edge.target);
    if (!source || !target) continue;
    const starts = onlySide(candidatePorts(source, target), forcedSide(edge, 'source'));
    const goals = onlySide(candidatePorts(target, source), forcedSide(edge, 'target'));
    const found = round.route(edge, starts, goals, null);
    if (!found) continue;
    const straight = simplify(found.points).length === 2;
    first.set(edge.id, { start: found.start, goal: found.goal, straight });
  }
  return first;
}

/** Anden runde: de endelige veje mellem de fordelte punkter; brugte stykker gøres dyrere. */
function layRoutes(
  edges: readonly OrthoEdge[],
  round: Round,
  fixed: ReadonlyMap<string, { start?: Port; goal?: Port }>,
): Map<string, Point[]> {
  const usage = new SegmentUsage();
  const result = new Map<string, Point[]>();
  for (const edge of edges) {
    const ports = fixed.get(edge.id);
    if (!ports?.start || !ports.goal) continue;
    const found = round.route(edge, [ports.start], [ports.goal], usage);
    const raw = found ? found.points : [ports.start.point, ports.goal.point];
    // Brug registreres pr. gitterstykke (samme stykker som søgningen ser på).
    for (let i = 1; i < raw.length; i++) usage.add(raw[i - 1] as Point, raw[i] as Point);
    result.set(edge.id, simplify(raw));
  }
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
  cache: OrthoRouteCache = sharedCache,
): Map<string, Point[]> {
  const all = [...rects.values()];
  const obstacles: Obstacles = {
    index: new ObstacleIndex([...rects], CLEARANCE),
    whole: boundingBox(all, 2 * CLEARANCE),
    all: (open) => (open ? [...rects].filter(([id]) => !open.has(id)).map(([, r]) => r) : all),
  };
  const round: Round = {
    rects,
    route(edge, starts, goals, usage) {
      const source = rects.get(edge.source);
      const target = rects.get(edge.target);
      if (!source || !target) return null;
      const open = passable?.(edge);
      const request = { obstacles, ends: [source, target] as const, starts, goals, usage };
      return routeLocally({ ...request, open: open?.size ? open : undefined }, cache);
    },
  };
  const first = chooseSides(edges, round);
  return layRoutes(edges, round, distributePorts(edges, rects, first));
}
