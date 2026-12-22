// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Rækkefølgen i hvert lag, så forbindelser krydser så lidt som muligt: gennemløb ned og op efter
 * naboernes gennemsnitlige plads (barycenter), derefter ombytning af naboer, så længe det hjælper.
 * En forbindelse i samme lag (fx en association) koster for hver node, den springer over, for som
 * lige linje går den gennem dem. Den bedste rækkefølge undervejs beholdes, og der stoppes, når
 * gennemløbene ikke længere forbedrer den. Internt bruges talindekser, så store diagrammer går hurtigt.
 */

export interface OrderGraph {
  /** Naboer i laget over og under (pladsholdere for lange kanter er almindelige noder her). */
  readonly up: ReadonlyMap<string, readonly string[]>;
  readonly down: ReadonlyMap<string, readonly string[]>;
  /** Naboer i samme lag. */
  readonly flat: ReadonlyMap<string, readonly string[]>;
}

/** Hvad en node i samme lag koster for hver node, forbindelsen springer over. */
const FLAT_WEIGHT = 3;
const SWEEPS = 16;
/** Gennemløbene stopper, når så mange i træk ikke har givet en bedre rækkefølge. */
const PATIENCE = 3;
const TRANSPOSE_PASSES = 8;

interface Indexed {
  readonly up: number[][];
  readonly down: number[][];
  readonly flat: number[][];
  readonly pos: Int32Array;
  readonly layers: number[][];
}

function indexed(initial: readonly string[][], graph: OrderGraph): { g: Indexed; ids: string[] } {
  const ids = initial.flat();
  const index = new Map(ids.map((id, i) => [id, i]));
  const list = (map: ReadonlyMap<string, readonly string[]>) =>
    ids.map((id) => (map.get(id) ?? []).flatMap((m) => index.get(m) ?? []));
  const layers = initial.map((layer) => layer.map((id) => index.get(id) as number));
  const pos = new Int32Array(ids.length);
  for (const layer of layers) layer.forEach((v, i) => (pos[v] = i));
  return {
    g: { up: list(graph.up), down: list(graph.down), flat: list(graph.flat), pos, layers },
    ids,
  };
}

/** Antal krydsninger mellem et lag og laget under: par af kanter hvis ender står modsat. */
function crossingsBelow(upper: readonly number[], g: Indexed): number {
  const targets: number[] = [];
  for (const u of upper) {
    const start = targets.length;
    for (const v of g.down[u] ?? []) targets.push(g.pos[v] as number);
    const part = targets.slice(start).sort((a, b) => a - b);
    for (let k = 0; k < part.length; k++) targets[start + k] = part[k] as number;
  }
  const size = targets.reduce((m, t) => Math.max(m, t + 1), 0);
  const tree = new Int32Array(size + 1);
  let count = 0;
  targets.forEach((t, inserted) => {
    let atMost = 0;
    for (let k = t + 1; k > 0; k -= k & -k) atMost += tree[k] as number;
    count += inserted - atMost;
    for (let k = t + 1; k <= size; k += k & -k) tree[k] = (tree[k] as number) + 1;
  });
  return count;
}

function flatCost(v: number, g: Indexed): number {
  let cost = 0;
  const p = g.pos[v] as number;
  for (const m of g.flat[v] ?? []) cost += Math.max(0, Math.abs(p - (g.pos[m] as number)) - 1);
  return cost;
}

function totalCost(g: Indexed): number {
  let cost = 0;
  g.layers.forEach((layer, i) => {
    if (i + 1 < g.layers.length) cost += crossingsBelow(layer, g);
    for (const v of layer) cost += (FLAT_WEIGHT * flatCost(v, g)) / 2;
  });
  return cost;
}

/** Sortér et lag efter naboernes plads i et fast nabolag; noder uden naboer bliver, hvor de er. */
function sweepLayer(layer: number[], near: readonly number[][], g: Indexed): void {
  const keyed = layer.map((v, i) => {
    const ms = near[v] ?? [];
    let sum = 0;
    for (const m of ms) sum += g.pos[m] as number;
    return { v, i, key: ms.length ? sum / ms.length : i };
  });
  keyed.sort((a, b) => a.key - b.key || a.i - b.i);
  keyed.forEach((k, i) => {
    layer[i] = k.v;
    g.pos[k.v] = i;
  });
}

/** Krydsninger mellem u's og v's kanter mod ét nabolag, når u står til venstre for v. */
function pairCrossings(u: number, v: number, near: readonly number[][], g: Indexed): number {
  let count = 0;
  for (const a of near[u] ?? [])
    for (const b of near[v] ?? []) if ((g.pos[a] as number) > (g.pos[b] as number)) count++;
  return count;
}

function swapGain(u: number, v: number, g: Indexed): number {
  const crossings = (a: number, b: number) =>
    pairCrossings(a, b, g.up, g) + pairCrossings(a, b, g.down, g);
  const flat = () => FLAT_WEIGHT * (flatCost(u, g) + flatCost(v, g));
  const before = crossings(u, v) + flat();
  const [pu, pv] = [g.pos[u] as number, g.pos[v] as number];
  [g.pos[u], g.pos[v]] = [pv, pu];
  const after = crossings(v, u) + flat();
  [g.pos[u], g.pos[v]] = [pu, pv];
  return before - after;
}

/** Bytter naboer i lagene, så længe det fjerner krydsninger eller overspring. */
function transpose(g: Indexed): void {
  for (let pass = 0; pass < TRANSPOSE_PASSES; pass++) {
    let improved = false;
    for (const layer of g.layers)
      for (let i = 0; i + 1 < layer.length; i++) {
        const [u, v] = [layer[i] as number, layer[i + 1] as number];
        if (swapGain(u, v, g) <= 0) continue;
        [layer[i], layer[i + 1]] = [v, u];
        [g.pos[v], g.pos[u]] = [i, i + 1];
        improved = true;
      }
    if (!improved) return;
  }
}

export function orderLayers(initial: readonly string[][], graph: OrderGraph): string[][] {
  const { g, ids } = indexed(initial, graph);
  transpose(g);
  let best = g.layers.map((l) => [...l]);
  let bestCost = totalCost(g);
  let stale = 0;
  for (let sweep = 0; sweep < SWEEPS && bestCost > 0 && stale < PATIENCE; sweep++) {
    const downward = sweep % 2 === 0;
    const n = g.layers.length;
    for (let k = 1; k < n; k++) {
      const i = downward ? k : n - 1 - k;
      sweepLayer(g.layers[i] as number[], downward ? g.up : g.down, g);
    }
    transpose(g);
    const cost = totalCost(g);
    stale++;
    if (cost < bestCost) [bestCost, best, stale] = [cost, g.layers.map((l) => [...l]), 0];
  }
  return best.map((layer) => layer.map((v) => ids[v] as string));
}
