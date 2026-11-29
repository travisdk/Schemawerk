// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';
import { snap } from './geometry';

export interface ArrangeNode {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

export interface ArrangeEdge {
  readonly source: string;
  readonly target: string;
  /**
   * Hvordan kanten påvirker rækkerne:
   * - 'up': målet lægges over kilden (fx generalisering: overklassen øverst)
   * - 'down': målet lægges under kilden (fx komposition: delen under helheden)
   * - 'none': ingen rækkekrav, men kanten trækker noderne mod hinanden vandret
   */
  readonly direction: 'up' | 'down' | 'none';
}

export const ARRANGE_GAPS = { column: 120, row: 96 } as const;

/** Bredden af en usynlig pladsholder for en kant der springer rækker over. */
const DUMMY_WIDTH = 48;
const DUMMY_PREFIX = '\u0000dummy:';

/**
 * Rækker via længste sti over "skal ligge under"-krav. Cykler (fx A ⇄ B i et
 * tilstandsdiagram) brydes ved en dybde-først-søgning fra kilderne, hvor
 * kanter tilbage til en node på den aktuelle sti ignoreres.
 */
function computeRanks(ids: readonly string[], edges: readonly ArrangeEdge[]): Map<string, number> {
  const known = new Set(ids);
  const below = new Map<string, string[]>(); // node -> noder der skal ligge under den
  const hasUpper = new Set<string>();
  for (const e of edges) {
    if (e.direction === 'none' || e.source === e.target) continue;
    if (!known.has(e.source) || !known.has(e.target)) continue;
    const [upper, lower] = e.direction === 'up' ? [e.target, e.source] : [e.source, e.target];
    below.set(upper, [...(below.get(upper) ?? []), lower]);
    hasUpper.add(lower);
  }
  // Find de kanter der giver en cykel, og drop dem.
  const kept = new Map<string, string[]>();
  const state = new Map<string, 'active' | 'done'>();
  const visit = (id: string) => {
    state.set(id, 'active');
    for (const next of below.get(id) ?? []) {
      if (state.get(next) === 'active') continue; // tilbagegående kant
      kept.set(id, [...(kept.get(id) ?? []), next]);
      if (!state.has(next)) visit(next);
    }
    state.set(id, 'done');
  };
  for (const id of ids) if (!hasUpper.has(id) && !state.has(id)) visit(id);
  for (const id of ids) if (!state.has(id)) visit(id);

  // Længste sti ovenfra i den cyklusfri graf.
  const rank = new Map<string, number>(ids.map((id) => [id, 0]));
  const order: string[] = [];
  const seen = new Set<string>();
  const topo = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const next of kept.get(id) ?? []) topo(next);
    order.unshift(id);
  };
  for (const id of ids) topo(id);
  for (const id of order) {
    for (const next of kept.get(id) ?? []) {
      rank.set(next, Math.max(rank.get(next) ?? 0, (rank.get(id) ?? 0) + 1));
    }
  }

  // Noder uden rækkekrav (fx kun associationer eller noter) lægges i samme
  // række som deres nabo i stedet for øverst.
  const constrained = new Set<string>();
  const neighbors = new Map<string, string[]>();
  for (const e of edges) {
    if (!known.has(e.source) || !known.has(e.target) || e.source === e.target) continue;
    if (e.direction !== 'none') {
      constrained.add(e.source);
      constrained.add(e.target);
    }
    neighbors.set(e.source, [...(neighbors.get(e.source) ?? []), e.target]);
    neighbors.set(e.target, [...(neighbors.get(e.target) ?? []), e.source]);
  }
  const settled = new Set(constrained);
  for (let pass = 0; pass < ids.length; pass++) {
    let changed = false;
    for (const id of ids) {
      if (settled.has(id)) continue;
      const anchors = (neighbors.get(id) ?? []).filter((m) => settled.has(m));
      if (anchors.length === 0) continue;
      rank.set(id, Math.min(...anchors.map((m) => rank.get(m) ?? 0)));
      settled.add(id);
      changed = true;
    }
    if (!changed) break;
  }
  return rank;
}

/**
 * Enkelt lagdelt auto-layout (Sugiyama-agtigt): rækker ud fra relationernes
 * retning, og rækkefølgen i hver række efter naboernes gennemsnitlige
 * position (barycenter) i et gennemløb ned og et op. Bruges til import og
 * "Arrangér".
 */
export function arrangeLayered(
  nodes: readonly ArrangeNode[],
  edges: readonly ArrangeEdge[],
): Map<string, Point> {
  const rank = computeRanks(
    nodes.map((n) => n.id),
    edges,
  );
  const known = new Set(nodes.map((n) => n.id));
  const neighbors = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    neighbors.set(a, [...(neighbors.get(a) ?? []), b]);
    neighbors.set(b, [...(neighbors.get(b) ?? []), a]);
  };
  // En kant der springer rækker over, får en usynlig pladsholder i hver
  // mellemliggende række. Så optager den plads der, og noder i de rækker
  // skubbes til siden i stedet for at ligge oven på kanten.
  const dummies: ArrangeNode[] = [];
  edges.forEach((e, index) => {
    if (e.source === e.target || !known.has(e.source) || !known.has(e.target)) return;
    const from = rank.get(e.source) ?? 0;
    const to = rank.get(e.target) ?? 0;
    if (Math.abs(to - from) <= 1) {
      link(e.source, e.target);
      return;
    }
    const step = to > from ? 1 : -1;
    let previous = e.source;
    for (let r = from + step; r !== to; r += step) {
      const id = `${DUMMY_PREFIX}${index}:${r}`;
      dummies.push({ id, width: DUMMY_WIDTH, height: 0 });
      rank.set(id, r);
      link(previous, id);
      previous = id;
    }
    link(previous, e.target);
  });

  const rows: ArrangeNode[][] = [];
  for (const n of [...nodes, ...dummies]) (rows[rank.get(n.id) ?? 0] ??= []).push(n);
  const filled = rows.filter((r): r is ArrangeNode[] => Array.isArray(r) && r.length > 0);

  const centerX = new Map<string, number>();
  const place = (row: ArrangeNode[]) => {
    const total = row.reduce((sum, n) => sum + n.width, 0) + ARRANGE_GAPS.column * (row.length - 1);
    let x = -total / 2;
    for (const n of row) {
      centerX.set(n.id, x + n.width / 2);
      x += n.width + ARRANGE_GAPS.column;
    }
  };
  const reorder = (row: ArrangeNode[], reference: ReadonlySet<string>): ArrangeNode[] =>
    row
      .map((n, i) => {
        const xs = (neighbors.get(n.id) ?? [])
          .filter((m) => reference.has(m))
          .map((m) => centerX.get(m))
          .filter((v): v is number => v !== undefined);
        const own = centerX.get(n.id) ?? i;
        return { n, i, key: xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : own };
      })
      .sort((a, b) => (a.key === b.key ? a.i - b.i : a.key - b.key))
      .map((o) => o.n);

  filled.forEach(place);
  // Ned: sortér efter naboer i rækkerne over; op: efter naboer i rækkerne under.
  for (let i = 1; i < filled.length; i++) {
    const above = new Set(
      filled
        .slice(0, i)
        .flat()
        .map((n) => n.id),
    );
    filled[i] = reorder(filled[i] ?? [], above);
    place(filled[i] ?? []);
  }
  for (let i = filled.length - 2; i >= 0; i--) {
    const below = new Set(
      filled
        .slice(i + 1)
        .flat()
        .map((n) => n.id),
    );
    filled[i] = reorder(filled[i] ?? [], below);
    place(filled[i] ?? []);
  }
  // Til sidst: naboer i samme række (fx associationer) samles ved én omgang efter alle naboer.
  for (let i = 0; i < filled.length; i++) {
    const all = new Set([...nodes, ...dummies].map((n) => n.id));
    filled[i] = reorder(filled[i] ?? [], all);
    place(filled[i] ?? []);
  }

  const positions = new Map<string, Point>();
  let y = 0;
  for (const row of filled) {
    for (const n of row) {
      if (n.id.startsWith(DUMMY_PREFIX)) continue;
      positions.set(n.id, { x: snap((centerX.get(n.id) ?? 0) - n.width / 2), y: snap(y) });
    }
    y += Math.max(...row.map((n) => n.height)) + ARRANGE_GAPS.row;
  }
  return positions;
}
