// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge } from '@schemawerk/core';
import { edgeMark, labelOf } from './mark';
import { markClassEdge } from './mark-class';
import type { EdgeRules } from './relations';

const INHERITANCE = new Set(['uml.generalization', 'uml.realization']);
const ASSOCIATION = new Set([
  'uml.association',
  'uml.directed-association',
  'uml.composition',
  'uml.aggregation',
  'uml.id-reference',
]);
const family = (type: string) =>
  INHERITANCE.has(type) ? 'inheritance' : ASSOCIATION.has(type) ? 'association' : type;

/** En association der i hånden er gjort til komposition eller aggregering, forbliver det. */
const refined = (old: DiagramEdge, fresh: DiagramEdge) =>
  (old.type === 'uml.composition' || old.type === 'uml.aggregation') &&
  (fresh.type === 'uml.association' || fresh.type === 'uml.directed-association');

const OWNED = ['sourceLabel', 'targetLabel'] as const;

function merge(old: DiagramEdge, fresh: DiagramEdge): DiagramEdge {
  const written = edgeMark(old)?.label ?? '';
  const custom = labelOf(old) !== '' && labelOf(old) !== written;
  const owned: readonly string[] = custom ? OWNED : [...OWNED, 'label'];
  const data = Object.fromEntries([
    ...Object.entries(old.data).filter(([key]) => !owned.includes(key)),
    ...Object.entries(fresh.data).filter(([key]) => owned.includes(key)),
  ]) as DiagramEdge['data'];
  const marked = markClassEdge(fresh).data.code;
  return {
    ...old,
    type: refined(old, fresh) ? old.type : fresh.type,
    data: { ...data, ...(marked ? { code: marked } : {}) },
  };
}

function difference(old: DiagramEdge, next: DiagramEdge): string {
  const read = (e: DiagramEdge, field: string) =>
    field === 'type' ? e.type.replace('uml.', '') : e.data[field];
  return ['type', ...OWNED, 'label']
    .flatMap((field) => {
      const [a, b] = [read(old, field), read(next, field)];
      return a === b ? [] : [`${field} ${String(a ?? '–')} → ${String(b ?? '–')}`];
    })
    .join(', ');
}

export const CLASS_EDGES: EdgeRules = {
  signature: (_doc, e) => `${family(e.type)} ${edgeMark(e)?.label ?? labelOf(e)}`,
  // Kun relationer fra koden må skifte etiket; dem tegnet i hånden parres kun på samme etiket.
  compatible: (old, fresh) => edgeMark(old) !== null && family(old.type) === family(fresh.type),
  merge,
  difference,
  mark: markClassEdge,
};
