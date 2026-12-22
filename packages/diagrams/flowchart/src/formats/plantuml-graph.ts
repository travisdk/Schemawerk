// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Grafanalyse til PlantUML-eksporten: bagudpile (løkker), nåbarhed og sammenløb.
import type { DiagramDocument, DiagramEdge } from '@schemawerk/core';
import { isFlow, isShape, roleOf } from '../model';

export interface Graph {
  readonly out: ReadonlyMap<string, DiagramEdge[]>;
  /** Pile der peger tilbage til et element, forløbet allerede er i gang med. */
  readonly back: ReadonlySet<string>;
  readonly starts: readonly string[];
  /** Den rækkefølge elementerne ligger i forløbet (uden bagudpile). */
  readonly order: ReadonlyMap<string, number>;
}

function search(out: Graph['out'], roots: readonly string[]) {
  const back = new Set<string>();
  const state = new Map<string, 'open' | 'done'>();
  const finished: string[] = [];
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const edge of out.get(id) ?? []) {
      const next = state.get(edge.target);
      if (next === 'open') back.add(edge.id);
      else if (!next) visit(edge.target);
    }
    state.set(id, 'done');
    finished.push(id);
  };
  for (const root of roots) if (!state.has(root)) visit(root);
  return { back, order: new Map(finished.reverse().map((id, i) => [id, i])) };
}

export function graphOf(doc: DiagramDocument): Graph {
  const shapes = doc.nodes.filter(isShape);
  const out = new Map<string, DiagramEdge[]>(shapes.map((n) => [n.id, []]));
  const targets = new Set<string>();
  for (const edge of doc.edges.filter(isFlow)) {
    out.get(edge.source)?.push(edge);
    targets.add(edge.target);
  }
  const starts = shapes
    .filter((n) => roleOf(n) === 'start' || !targets.has(n.id))
    .sort((a, b) => Number(roleOf(b) === 'start') - Number(roleOf(a) === 'start'))
    .map((n) => n.id);
  const roots = [...starts, ...shapes.map((n) => n.id)];
  return { out, starts, ...search(out, roots) };
}

/**
 * Alle elementer, der kan nås fra `from` uden bagudpile (inklusive `from`). Søgningen går ikke forbi
 * elementerne i `stop` (fx en løkkes hale), så grene inde i en løkke ikke løber sammen uden for den.
 */
export function reachable(
  graph: Graph,
  from: string,
  stop: ReadonlySet<string> = new Set(),
): Set<string> {
  const seen = new Set([from]);
  const queue = [from];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    if (stop.has(id)) continue;
    for (const edge of graph.out.get(id) ?? []) {
      if (graph.back.has(edge.id) || seen.has(edge.target)) continue;
      seen.add(edge.target);
      queue.push(edge.target);
    }
  }
  return seen;
}

/** Det første element alle grenene når; null, når de ikke løber sammen. */
export function joinOf(
  graph: Graph,
  branches: readonly string[],
  stop: ReadonlySet<string>,
): string | null {
  const sets = branches.map((b) => reachable(graph, b, stop));
  const shared = [...(sets[0] ?? [])].filter((id) => sets.every((s) => s.has(id)));
  shared.sort((a, b) => (graph.order.get(a) ?? 0) - (graph.order.get(b) ?? 0));
  return shared[0] ?? null;
}
