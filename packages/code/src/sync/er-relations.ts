// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange, DiagramDocument, DiagramEdge } from '@schemawerk/core';
import { attributesOf } from '@schemawerk/diagram-er';
import { edgeMark, labelOf, markEdge } from './mark';

export interface EdgeMatch {
  /** Ny kant (id) → id'et den får i det opdaterede diagram. */
  readonly ids: ReadonlyMap<string, string>;
  readonly edges: DiagramEdge[];
  readonly changes: CodeChange[];
}

/** Kolonnerne der bærer en relation, i begge ender. */
function columnsOf(doc: DiagramDocument, edge: DiagramEdge): string {
  return doc.nodes
    .filter((n) => n.id === edge.source || n.id === edge.target)
    .flatMap((n) => attributesOf(n))
    .filter((a) => a.relation === edge.id)
    .map((a) => a.name.toLowerCase())
    .sort()
    .join(',');
}

/** Parrer kanter: først ender og kolonner, derefter kun ender (fx en omdøbt fremmednøgle). */
function pair(
  current: DiagramDocument,
  fresh: DiagramDocument,
  nodeId: (freshId: string) => string,
): Map<string, DiagramEdge> {
  const pairs = new Map<string, DiagramEdge>();
  const used = new Set<string>();
  for (const columns of [true, false])
    for (const edge of fresh.edges) {
      if (pairs.has(edge.id)) continue;
      const found = current.edges.find(
        (old) =>
          !used.has(old.id) &&
          old.source === nodeId(edge.source) &&
          old.target === nodeId(edge.target) &&
          (!columns || columnsOf(current, old) === columnsOf(fresh, edge)),
      );
      if (!found) continue;
      pairs.set(edge.id, found);
      used.add(found.id);
    }
  return pairs;
}

const OWNED = ['sourceCardinality', 'targetCardinality', 'onDelete'] as const;

function mergedEdge(old: DiagramEdge, fresh: DiagramEdge): DiagramEdge {
  const written = edgeMark(old)?.label ?? '';
  const custom = labelOf(old) !== '' && labelOf(old) !== written;
  const owned: readonly string[] = custom ? OWNED : [...OWNED, 'label'];
  const data = Object.fromEntries([
    ...Object.entries(old.data).filter(([key]) => !owned.includes(key)),
    ...Object.entries(fresh.data).filter(([key]) => owned.includes(key)),
  ]);
  return markEdge({ ...old, type: fresh.type, data: data as DiagramEdge['data'] }, labelOf(fresh));
}

function difference(old: DiagramEdge, next: DiagramEdge): string {
  const parts = ['type', ...OWNED, 'label'].flatMap((field) => {
    const [a, b] = field === 'type' ? [old.type, next.type] : [old.data[field], next.data[field]];
    return a === b ? [] : [`${field} ${String(a ?? '–')} → ${String(b ?? '–')}`];
  });
  return parts.join(', ');
}

export function mergeRelations(
  current: DiagramDocument,
  fresh: DiagramDocument,
  nodeId: (freshId: string) => string,
  nameOf: (id: string) => string,
  dropped: (old: DiagramEdge) => boolean,
): EdgeMatch {
  const pairs = pair(current, fresh, nodeId);
  const changes: CodeChange[] = [];
  const ids = new Map<string, string>();
  const name = (e: DiagramEdge) => `${nameOf(e.source)} → ${nameOf(e.target)}`;
  const merged = new Map<string, DiagramEdge>();
  const added: DiagramEdge[] = [];
  for (const edge of fresh.edges) {
    const old = pairs.get(edge.id);
    ids.set(edge.id, old?.id ?? edge.id);
    if (old) {
      const next = mergedEdge(old, edge);
      const detail = difference(old, next);
      if (detail) changes.push({ kind: 'changed', element: 'relation', name: name(next), detail });
      merged.set(old.id, next);
    } else {
      const next = markEdge(
        { ...edge, source: nodeId(edge.source), target: nodeId(edge.target) },
        labelOf(edge),
      );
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
