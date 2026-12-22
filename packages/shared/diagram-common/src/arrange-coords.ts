// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Vandrette placeringer i lagene med fast rækkefølge. Hver node trækkes mod sine naboer i laget
 * over eller under; mindsteafstandene holdes med en vægtet isoton regression (pool adjacent
 * violators), som giver den placering, der samlet flytter mindst. Pladsholdere for lange kanter
 * vejer mest, så lange forbindelser bliver lige; noder uden naboer giver let efter.
 */

export interface CoordGraph {
  readonly up: ReadonlyMap<string, readonly string[]>;
  readonly down: ReadonlyMap<string, readonly string[]>;
  readonly width: (id: string) => number;
  /** Mindste afstand mellem to naboer i et lag (fra kant til kant). */
  readonly gap: (left: string, right: string) => number;
  readonly isDummy: (id: string) => boolean;
}

const PASSES = 10;
const GRAVITY = 0.1;

/** Ønsket midte: medianen af naboernes midter (gennemsnittet af de to midterste). */
function wanted(near: readonly number[], x: Float64Array): number | null {
  if (near.length === 0) return null;
  const xs = near.map((m) => x[m] as number).sort((a, b) => a - b);
  const mid = (xs.length - 1) / 2;
  return ((xs[Math.floor(mid)] as number) + (xs[Math.ceil(mid)] as number)) / 2;
}

/** Midterne tættest på `target` (vægtet), med rækkefølgen og mindsteafstandene overholdt. */
export function fitLayer(
  target: readonly number[],
  weight: readonly number[],
  sep: readonly number[],
): number[] {
  const offset: number[] = [];
  let sum = 0;
  target.forEach((_, i) => {
    if (i > 0) sum += sep[i - 1] ?? 0;
    offset.push(sum);
  });
  const blocks: { w: number; wt: number; n: number }[] = [];
  target.forEach((t, i) => {
    const w = weight[i] ?? 1;
    blocks.push({ w, wt: w * (t - (offset[i] ?? 0)), n: 1 });
    for (;;) {
      const last = blocks[blocks.length - 1];
      const prev = blocks[blocks.length - 2];
      if (!last || !prev || prev.wt / prev.w <= last.wt / last.w) break;
      blocks.splice(-2, 2, { w: prev.w + last.w, wt: prev.wt + last.wt, n: prev.n + last.n });
    }
  });
  const result: number[] = [];
  for (const b of blocks) for (let k = 0; k < b.n; k++) result.push(b.wt / b.w);
  return result.map((y, i) => y + (offset[i] ?? 0));
}

/** Det der ikke ændrer sig mellem gennemløbene, med talindekser. */
interface Fixed {
  readonly up: number[][];
  readonly down: number[][];
  readonly both: number[][];
  readonly dummy: boolean[];
  /** Mindste afstand mellem midterne af naboer i hvert lag. */
  readonly sep: number[][];
}

function placeLayer(
  layer: readonly number[],
  near: readonly number[][],
  sep: readonly number[],
  f: Fixed,
  x: Float64Array,
): void {
  const target: number[] = [];
  const weight: number[] = [];
  for (const v of layer) {
    const ms = near[v] ?? [];
    const want = wanted(ms, x);
    const own = want === null ? 0.05 : (f.dummy[v] ? 4 : 1) * Math.min(ms.length, 4);
    // Et svagt træk mod midten (x = 0), så lagene ikke glider skævt ud til siden.
    target.push(((want ?? (x[v] as number)) * own) / (own + GRAVITY));
    weight.push(own + GRAVITY);
  }
  fitLayer(target, weight, sep).forEach((value, i) => (x[layer[i] as number] = value));
}

/** Midten af hver node (lagene starter centreret om 0), med det hele flyttet, så den mindste venstre kant er 0. */
export function assignX(
  layers: readonly (readonly string[])[],
  graph: CoordGraph,
): Map<string, number> {
  const ids = layers.flat();
  const index = new Map(ids.map((id, i) => [id, i]));
  const list = (map: ReadonlyMap<string, readonly string[]>) =>
    ids.map((id) => (map.get(id) ?? []).flatMap((m) => index.get(m) ?? []));
  const up = list(graph.up);
  const down = list(graph.down);
  const rows = layers.map((layer) => layer.map((id) => index.get(id) as number));
  const width = ids.map((id) => graph.width(id));
  const f: Fixed = {
    up,
    down,
    both: up.map((u, i) => [...u, ...(down[i] ?? [])]),
    dummy: ids.map((id) => graph.isDummy(id)),
    sep: layers.map((layer) =>
      layer.slice(1).map((id, i) => {
        const left = layer[i] as string;
        return (graph.width(left) + graph.width(id)) / 2 + graph.gap(left, id);
      }),
    ),
  };
  const x = new Float64Array(ids.length);
  rows.forEach((row, r) => {
    // Spændet fra første nodes venstre kant til sidste nodes højre kant.
    const sep = (f.sep[r] ?? []).reduce((a, b) => a + b, 0);
    const [first, last] = [width[row[0] as number] ?? 0, width[row[row.length - 1] as number] ?? 0];
    const total = sep + first / 2 + last / 2;
    let at = -total / 2 + first / 2;
    row.forEach((v, i) => {
      if (i > 0) at += (f.sep[r] as number[])[i - 1] as number;
      x[v] = at;
    });
  });
  for (let pass = 0; pass < PASSES; pass++) {
    for (let r = 1; r < rows.length; r++)
      placeLayer(rows[r] as number[], f.up, f.sep[r] as number[], f, x);
    for (let r = rows.length - 2; r >= 0; r--)
      placeLayer(rows[r] as number[], f.down, f.sep[r] as number[], f, x);
  }
  rows.forEach((row, r) => placeLayer(row, f.both, f.sep[r] as number[], f, x));
  let left = Infinity;
  ids.forEach((_, v) => (left = Math.min(left, (x[v] as number) - (width[v] as number) / 2)));
  return new Map(ids.map((id, v) => [id, (x[v] as number) - left]));
}
