// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point, Rect } from '@schemawerk/core';

/**
 * Ruteplanlægning med rette vinkler uden om noderne.
 *
 * For hver forbindelse bygges et gitter af linjer langs nodernes kanter (med
 * en sikkerhedsafstand), og den billigste vej findes med A*: længde plus en
 * straf pr. knæk og pr. stykke der allerede bruges af en anden forbindelse.
 * Forbindelsen starter og slutter i et tilslutningspunkt midt på en side (eller
 * ud for den anden node, så et lige stykke er muligt); bagefter fordeles
 * punkterne jævnt, når flere forbindelser rammer samme side af en node.
 */

export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface OrthoEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
}

/** Afstand fra nodernes kanter til linjerne omkring dem. */
export const CLEARANCE = 24;
const BEND = 30;
const SHARED = 0.6;

const OUT: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left'];
const DIRS: readonly Point[] = [OUT.top, OUT.right, OUT.bottom, OUT.left];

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

/** Afstand mellem lige forbindelser der ellers ville ligge oven i hinanden. */
const PARALLEL_GAP = 16;

interface Port {
  readonly side: Side;
  readonly point: Point;
  /** Punktet uden for nodens sikkerhedsafstand, hvor gitteret begynder. */
  readonly stub: Point;
}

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

const strictlyInside = (r: Rect, p: Point, pad: number) =>
  p.x > r.x - pad + 0.01 &&
  p.x < r.x + r.width + pad - 0.01 &&
  p.y > r.y - pad + 0.01 &&
  p.y < r.y + r.height + pad - 0.01;

const segmentKey = (a: Point, b: Point) =>
  a.x < b.x || (a.x === b.x && a.y < b.y)
    ? `${a.x},${a.y};${b.x},${b.y}`
    : `${b.x},${b.y};${a.x},${a.y}`;

/** Binær hob til A*. */
class Heap<T> {
  private items: { key: number; value: T }[] = [];
  get size() {
    return this.items.length;
  }
  push(key: number, value: T) {
    const items = this.items;
    items.push({ key, value });
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((items[parent]?.key ?? 0) <= key) break;
      [items[i], items[parent]] = [items[parent] as never, items[i] as never];
      i = parent;
    }
  }
  pop(): T | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0 && last) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if ((items[l]?.key ?? Infinity) < (items[m]?.key ?? Infinity)) m = l;
        if ((items[r]?.key ?? Infinity) < (items[m]?.key ?? Infinity)) m = r;
        if (m === i) break;
        [items[i], items[m]] = [items[m] as never, items[i] as never];
        i = m;
      }
    }
    return top?.value;
  }
}

/**
 * Finder den billigste vej fra et af kildens tilslutningspunkter til et af
 * målets. Returnerer punkterne fra kildens side til målets side, eller null.
 */
function search(
  obstacles: readonly Rect[],
  starts: readonly Port[],
  goals: readonly Port[],
  usage: ReadonlyMap<string, number>,
): { points: Point[]; start: Port; goal: Port } | null {
  const xs = new Set<number>();
  const ys = new Set<number>();
  for (const r of obstacles) {
    xs.add(r.x - CLEARANCE);
    xs.add(r.x + r.width + CLEARANCE);
    ys.add(r.y - CLEARANCE);
    ys.add(r.y + r.height + CLEARANCE);
  }
  for (const p of [...starts, ...goals]) {
    xs.add(p.stub.x);
    ys.add(p.stub.y);
  }
  // Midterlinjer mellem nabolinjer giver plads til at gå mellem noder.
  const addMidlines = (set: Set<number>) => {
    const sorted = [...set].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1] ?? 0;
      const b = sorted[i] ?? 0;
      if (b - a > CLEARANCE) set.add((a + b) / 2);
    }
    return [...set].sort((a, b) => a - b);
  };
  const X = addMidlines(xs);
  const Y = addMidlines(ys);
  const xi = new Map(X.map((v, i) => [v, i]));
  const yi = new Map(Y.map((v, i) => [v, i]));

  const blocked = new Map<number, boolean>();
  const pointBlocked = (i: number, j: number) => {
    const key = i * 100003 + j;
    let value = blocked.get(key);
    if (value === undefined) {
      const p = { x: X[i] ?? 0, y: Y[j] ?? 0 };
      value = obstacles.some((r) => strictlyInside(r, p, CLEARANCE));
      blocked.set(key, value);
    }
    return value;
  };
  const segmentBlocked = (a: Point, b: Point) => {
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return obstacles.some((r) => strictlyInside(r, mid, CLEARANCE));
  };

  const goalAt = new Map<string, Port[]>();
  for (const g of goals) {
    const key = `${xi.get(g.stub.x)},${yi.get(g.stub.y)}`;
    goalAt.set(key, [...(goalAt.get(key) ?? []), g]);
  }
  const heuristic = (i: number, j: number) =>
    Math.min(
      ...goals.map((g) => Math.abs((X[i] ?? 0) - g.stub.x) + Math.abs((Y[j] ?? 0) - g.stub.y)),
    );

  // Tilstand: gitterpunkt + retning (0-3). Kost: længde + knæk + delte stykker.
  const stateKey = (i: number, j: number, d: number) => (i * Y.length + j) * 4 + d;
  const best = new Map<number, number>();
  const previous = new Map<number, number>();
  const startOf = new Map<number, Port>();
  const heap = new Heap<{ i: number; j: number; d: number; cost: number }>();
  for (const s of starts) {
    const i = xi.get(s.stub.x);
    const j = yi.get(s.stub.y);
    if (i === undefined || j === undefined || pointBlocked(i, j)) continue;
    const d = DIRS.indexOf(OUT[s.side]);
    const k = stateKey(i, j, d);
    if ((best.get(k) ?? Infinity) <= 0) continue;
    best.set(k, 0);
    startOf.set(k, s);
    heap.push(heuristic(i, j), { i, j, d, cost: 0 });
  }

  let found: { key: number; goal: Port } | null = null;
  let foundCost = Infinity;
  while (heap.size > 0) {
    const node = heap.pop();
    if (!node) break;
    const k = stateKey(node.i, node.j, node.d);
    if (node.cost > (best.get(k) ?? Infinity)) continue;
    if (node.cost + heuristic(node.i, node.j) >= foundCost) break;
    const here = { x: X[node.i] ?? 0, y: Y[node.j] ?? 0 };
    for (const goal of goalAt.get(`${node.i},${node.j}`) ?? []) {
      // Ankomst skal gå ind i målet (modsat sidens udadgående retning).
      const inward = DIRS.findIndex((d) => d.x === -OUT[goal.side].x && d.y === -OUT[goal.side].y);
      const total = node.cost + (node.d === inward ? 0 : BEND);
      if (total < foundCost) {
        foundCost = total;
        found = { key: k, goal };
      }
    }
    for (let d = 0; d < 4; d++) {
      const dir = DIRS[d] as Point;
      if (dir.x === -(DIRS[node.d]?.x ?? 0) && dir.y === -(DIRS[node.d]?.y ?? 0)) continue;
      const ni = node.i + dir.x;
      const nj = node.j + dir.y;
      if (ni < 0 || nj < 0 || ni >= X.length || nj >= Y.length || pointBlocked(ni, nj)) continue;
      const there = { x: X[ni] ?? 0, y: Y[nj] ?? 0 };
      if (segmentBlocked(here, there)) continue;
      const length = Math.abs(there.x - here.x) + Math.abs(there.y - here.y);
      const shared = usage.get(segmentKey(here, there)) ?? 0;
      const cost = node.cost + length * (1 + SHARED * shared) + (d === node.d ? 0 : BEND);
      const nk = stateKey(ni, nj, d);
      if (cost >= (best.get(nk) ?? Infinity)) continue;
      best.set(nk, cost);
      previous.set(nk, k);
      heap.push(cost + heuristic(ni, nj), { i: ni, j: nj, d, cost });
    }
  }
  if (!found) return null;

  const grid: Point[] = [];
  let key: number | undefined = found.key;
  let start: Port | undefined;
  while (key !== undefined) {
    const cell = Math.floor(key / 4);
    grid.push({ x: X[Math.floor(cell / Y.length)] ?? 0, y: Y[cell % Y.length] ?? 0 });
    start = startOf.get(key) ?? start;
    key = previous.get(key);
  }
  grid.reverse();
  if (!start) return null;
  return { points: [start.point, ...grid, found.goal.point], start, goal: found.goal };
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

/**
 * Lægger alle forbindelser med rette vinkler uden om noderne. Første runde
 * vælger sider; anden runde fordeler punkterne på hver side og lægger de
 * endelige veje (forbindelser der deler stykker, gøres dyrere).
 */
export function routeOrthogonalEdges(
  edges: readonly OrthoEdge[],
  rects: ReadonlyMap<string, Rect & { readonly shape?: string }>,
  passable?: (edge: OrthoEdge) => ReadonlySet<string>,
): Map<string, Point[]> {
  const all = [...rects.values()];
  // Rammer en forbindelse må gå igennem (fx en sammensat tilstand om dens ende).
  const obstaclesFor = (edge: OrthoEdge): readonly Rect[] => {
    const open = passable?.(edge);
    if (!open || open.size === 0) return all;
    return [...rects].filter(([id]) => !open.has(id)).map(([, r]) => r);
  };
  const result = new Map<string, Point[]>();
  const first = new Map<string, { start: Port; goal: Port; straight: boolean }>();
  for (const edge of edges) {
    const source = rects.get(edge.source);
    const target = rects.get(edge.target);
    if (!source || !target) continue;
    const found = search(
      obstaclesFor(edge),
      candidatePorts(source, target),
      candidatePorts(target, source),
      new Map(),
    );
    if (!found) continue;
    first.set(edge.id, {
      start: found.start,
      goal: found.goal,
      straight: simplify(found.points).length === 2,
    });
  }

  // Fordel tilslutningspunkterne pr. side, sorteret efter den anden ende.
  interface Entry {
    readonly edge: OrthoEdge;
    readonly end: 'start' | 'goal';
    readonly key: number;
    readonly straight: boolean;
  }
  const bySide = new Map<
    string,
    { rect: Rect & { readonly shape?: string }; side: Side; entries: Entry[] }
  >();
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
    // Runde figurer (ellipser, romber) bruger kun sidens midterste halvdel.
    const round = 'shape' in rect && rect.shape !== undefined && rect.shape !== 'rect';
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
      fixed.set(entry.edge.id, { ...fixed.get(entry.edge.id), [entry.end]: port });
    });
  }

  const usage = new Map<string, number>();
  for (const edge of edges) {
    const ports = fixed.get(edge.id);
    if (!ports?.start || !ports.goal) continue;
    const found = search(obstaclesFor(edge), [ports.start], [ports.goal], usage);
    const raw = found ? found.points : [ports.start.point, ports.goal.point];
    // Brug registreres pr. gitterstykke (samme stykker som søgningen ser på).
    for (let i = 1; i < raw.length; i++) {
      const k = segmentKey(raw[i - 1] as Point, raw[i] as Point);
      usage.set(k, (usage.get(k) ?? 0) + 1);
    }
    result.set(edge.id, simplify(raw));
  }
  return result;
}
