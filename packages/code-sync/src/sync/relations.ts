// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange, DiagramDocument, DiagramEdge } from '@schemawerk/core';

export interface EdgeMatch {
  /** Ny kant (id) → id'et den får i det opdaterede diagram. */
  readonly ids: ReadonlyMap<string, string>;
  readonly edges: DiagramEdge[];
  readonly changes: CodeChange[];
}

/** Hvordan en diagramtypes relationer parres og flettes. */
export interface EdgeRules {
  /** Det der adskiller flere relationer mellem samme par. */
  signature(doc: DiagramDocument, edge: DiagramEdge): string;
  /** Må en relation uden samme signatur stadig parres med den nye? */
  compatible(old: DiagramEdge, fresh: DiagramEdge): boolean;
  merge(old: DiagramEdge, fresh: DiagramEdge): DiagramEdge;
  difference(old: DiagramEdge, next: DiagramEdge): string;
  mark(fresh: DiagramEdge): DiagramEdge;
}

/** Parrer kanter: først ender og signatur, derefter kun ender (fx en omdøbt fremmednøgle). */
function pair(
  current: DiagramDocument,
  fresh: DiagramDocument,
  nodeId: (freshId: string) => string,
  rules: EdgeRules,
): Map<string, DiagramEdge> {
  const pairs = new Map<string, DiagramEdge>();
  const used = new Set<string>();
  for (const exact of [true, false])
    for (const edge of fresh.edges) {
      if (pairs.has(edge.id)) continue;
      const found = current.edges.find(
        (old) =>
          !used.has(old.id) &&
          old.source === nodeId(edge.source) &&
          old.target === nodeId(edge.target) &&
          (exact
            ? rules.signature(current, old) === rules.signature(fresh, edge)
            : rules.compatible(old, edge)),
      );
      if (!found) continue;
      pairs.set(edge.id, found);
      used.add(found.id);
    }
  return pairs;
}

export function mergeRelations(
  current: DiagramDocument,
  fresh: DiagramDocument,
  nodeId: (freshId: string) => string,
  nameOf: (id: string) => string,
  dropped: (old: DiagramEdge) => boolean,
  rules: EdgeRules,
): EdgeMatch {
  const pairs = pair(current, fresh, nodeId, rules);
  const changes: CodeChange[] = [];
  const ids = new Map<string, string>();
  const name = (e: DiagramEdge) => `${nameOf(e.source)} → ${nameOf(e.target)}`;
  const merged = new Map<string, DiagramEdge>();
  const added: DiagramEdge[] = [];
  for (const edge of fresh.edges) {
    const old = pairs.get(edge.id);
    ids.set(edge.id, old?.id ?? edge.id);
    if (old) {
      const next = rules.merge(old, edge);
      const detail = rules.difference(old, next);
      if (detail) changes.push({ kind: 'changed', element: 'relation', name: name(next), detail });
      merged.set(old.id, next);
    } else {
      const next = rules.mark({
        ...edge,
        source: nodeId(edge.source),
        target: nodeId(edge.target),
      });
      changes.push({ kind: 'added', element: 'relation', name: name(next) });
      added.push(next);
    }
  }
  const edges = current.edges.flatMap((old) => {
    const next = merged.get(old.id);
    if (next) return [next];
    if (!dropped(old)) return [old];
    changes.push({ kind: 'removed', element: 'relation', name: name(old) });
    return [];
  });
  return { ids, edges: [...edges, ...added], changes };
}
