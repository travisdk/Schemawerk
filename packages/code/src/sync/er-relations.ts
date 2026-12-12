// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge } from '@schemawerk/core';
import { attributesOf } from '@schemawerk/diagram-er';
import { edgeMark, labelOf, markEdge } from './mark';
import type { EdgeRules } from './relations';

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

export const ER_EDGES: EdgeRules = {
  signature: columnsOf,
  compatible: () => true,
  merge: mergedEdge,
  difference,
  mark: (fresh) => markEdge(fresh, labelOf(fresh)),
};
