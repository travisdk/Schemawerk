// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ArrangeEdge, ArrangeNode } from './arrange';

/**
 * Lagene i den lagdelte arrangering. Kanter med retning ('up'/'down') bestemmer, hvad der skal
 * ligge over hvad; cykler brydes. Et lag fyldes kun op til en største bredde, så et diagram ikke
 * bliver én lang række; resten skubbes ned. Noder uden retningskrav lægges ved deres naboer.
 */

/** Par af [over, under] uden cykler: kanter tilbage til en node på den aktuelle sti droppes. */
export function acyclicPairs(
  ids: readonly string[],
  edges: readonly ArrangeEdge[],
): Map<string, string[]> {
  const below = new Map<string, string[]>();
  const hasUpper = new Set<string>();
  for (const e of edges) {
    if (e.direction === 'none') continue;
    const [upper, lower] = e.direction === 'up' ? [e.target, e.source] : [e.source, e.target];
    below.set(upper, [...(below.get(upper) ?? []), lower]);
    hasUpper.add(lower);
  }
  const kept = new Map<string, string[]>();
  const state = new Map<string, 'active' | 'done'>();
  const visit = (id: string) => {
    state.set(id, 'active');
    for (const next of below.get(id) ?? []) {
      if (state.get(next) === 'active') continue;
      kept.set(id, [...(kept.get(id) ?? []), next]);
      if (!state.has(next)) visit(next);
    }
    state.set(id, 'done');
  };
  for (const id of ids) if (!hasUpper.has(id) && !state.has(id)) visit(id);
  for (const id of ids) if (!state.has(id)) visit(id);
  return kept;
}

/** Topologisk rækkefølge (Kahn), hvor den tidligste node i inputtet går først ved valg. */
function topological(ids: readonly string[], below: ReadonlyMap<string, string[]>): string[] {
  const index = new Map(ids.map((id, i) => [id, i]));
  const indegree = new Map(ids.map((id) => [id, 0]));
  for (const lowers of below.values())
    for (const l of lowers) indegree.set(l, (indegree.get(l) ?? 0) + 1);
  const ready = ids.filter((id) => indegree.get(id) === 0);
  const order: string[] = [];
  while (ready.length > 0) {
    ready.sort((a, b) => (index.get(a) ?? 0) - (index.get(b) ?? 0));
    const id = ready.shift() as string;
    order.push(id);
    for (const l of below.get(id) ?? []) {
      const left = (indegree.get(l) ?? 0) - 1;
      indegree.set(l, left);
      if (left === 0) ready.push(l);
    }
  }
  return order;
}

class Layers {
  readonly layer = new Map<string, number>();
  private readonly used: number[] = [];

  constructor(
    private readonly widths: ReadonlyMap<string, number>,
    private readonly limit: number,
    private readonly gap: number,
  ) {}

  fits(layer: number, id: string): boolean {
    const used = this.used[layer] ?? 0;
    return used === 0 || used + this.gap + (this.widths.get(id) ?? 0) <= this.limit;
  }

  put(id: string, layer: number): void {
    const used = this.used[layer] ?? 0;
    this.used[layer] = used + (used === 0 ? 0 : this.gap) + (this.widths.get(id) ?? 0);
    this.layer.set(id, layer);
  }

  /** Første lag fra `from` og nedad med plads. */
  firstFrom(from: number, id: string): number {
    let layer = from;
    while (!this.fits(layer, id)) layer++;
    return layer;
  }

  /** Laget nærmest `want` med plads (samme, under, over, to under …). */
  nearest(want: number, id: string): number {
    for (let d = 0; d <= this.used.length + 1; d++) {
      if (this.fits(want + d, id)) return want + d;
      if (want - d >= 0 && this.fits(want - d, id)) return want - d;
    }
    return this.used.length;
  }
}

const lowerMedian = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)] ?? 0;

/** Noder uden retningskrav: ved naboerne, bredde-først; en komponent uden krav får et frø. */
function placeFree(
  ids: readonly string[],
  neighbors: ReadonlyMap<string, readonly string[]>,
  layers: Layers,
): void {
  const degree = (id: string) => neighbors.get(id)?.length ?? 0;
  for (;;) {
    const queue = ids.filter(
      (id) => !layers.layer.has(id) && (neighbors.get(id) ?? []).some((m) => layers.layer.has(m)),
    );
    if (queue.length === 0) {
      const rest = ids.filter((id) => !layers.layer.has(id));
      if (rest.length === 0) return;
      const seed = rest.reduce((best, id) => (degree(id) > degree(best) ? id : best));
      layers.put(seed, layers.nearest(0, seed));
      continue;
    }
    for (const id of queue) {
      if (layers.layer.has(id)) continue;
      const placed = (neighbors.get(id) ?? []).flatMap((m) => layers.layer.get(m) ?? []);
      layers.put(id, layers.nearest(lowerMedian(placed), id));
    }
  }
}

/** Lag pr. node (0 øverst), uden tomme lag. */
export function assignLayers(
  nodes: readonly ArrangeNode[],
  edges: readonly ArrangeEdge[],
  limit: number,
  gap: number,
): Map<string, number> {
  const ids = nodes.map((n) => n.id);
  const below = acyclicPairs(ids, edges);
  const uppers = new Map<string, string[]>();
  for (const [upper, lowers] of below)
    for (const l of lowers) uppers.set(l, [...(uppers.get(l) ?? []), upper]);
  const constrained = new Set([...below.keys(), ...uppers.keys()]);
  const layers = new Layers(new Map(nodes.map((n) => [n.id, n.width])), limit, gap);
  for (const id of topological(ids, below)) {
    if (!constrained.has(id)) continue;
    const from = Math.max(0, ...(uppers.get(id) ?? []).map((u) => (layers.layer.get(u) ?? 0) + 1));
    layers.put(id, layers.firstFrom(from, id));
  }
  const neighbors = new Map<string, string[]>();
  for (const e of edges) {
    neighbors.set(e.source, [...(neighbors.get(e.source) ?? []), e.target]);
    neighbors.set(e.target, [...(neighbors.get(e.target) ?? []), e.source]);
  }
  placeFree(ids, neighbors, layers);
  const used = [...new Set(layers.layer.values())].sort((a, b) => a - b);
  const compact = new Map(used.map((l, i) => [l, i]));
  return new Map(ids.map((id) => [id, compact.get(layers.layer.get(id) ?? 0) ?? 0]));
}
