// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange, DiagramNode } from '@schemawerk/core';
import { attributesOf, indexesOf, type Attribute, type EntityIndex } from '@schemawerk/diagram-er';
import { indexKey, nodeMark } from './mark';

export interface Merged<T> {
  readonly list: T[];
  readonly changes: CodeChange[];
}

/** Det koden ejer på en kolonne, som tekst til sammenligning og visning. */
const FIELDS: readonly (readonly [string, (a: Attribute) => string])[] = [
  ['name', (a) => a.name],
  ['type', (a) => a.type],
  ['primary key', (a) => (a.pk ? 'yes' : 'no')],
  ['foreign key', (a) => (a.fk ? 'yes' : 'no')],
  ['unique', (a) => (a.unique ? 'yes' : 'no')],
  ['nullable', (a) => (a.nullable ? 'yes' : 'no')],
  ['default', (a) => a.default ?? '–'],
];

const difference = (old: Attribute, next: Attribute) =>
  FIELDS.filter(([, read]) => read(old) !== read(next))
    .map(([field, read]) => `${field} ${read(old)} → ${read(next)}`)
    .join(', ');

/**
 * Kolonnerne: koden bestemmer indholdet, diagrammet rækkefølgen og kommentarerne. `relationOf`
 * oversætter den nye relations id til den bevarede kants. `keep` beholder det, koden har mistet.
 */
export function mergeColumns(
  old: DiagramNode,
  fresh: DiagramNode,
  relationOf: (id: string) => string,
  keep: boolean,
): Merged<Attribute> {
  const table = fresh.text;
  const before = attributesOf(old);
  const after = attributesOf(fresh);
  const known = new Set(nodeMark(old)?.members ?? []);
  const changes: CodeChange[] = [];
  const next = (a: Attribute, previous?: Attribute): Attribute => ({
    ...a,
    comment: a.comment ?? previous?.comment ?? null,
    relation: a.relation ? relationOf(a.relation) : null,
  });
  const find = (list: readonly Attribute[], name: string) =>
    list.find((a) => a.name.toLowerCase() === name.toLowerCase());
  const list: Attribute[] = [];
  for (const a of before) {
    const found = find(after, a.name);
    if (found) {
      const detail = difference(a, found);
      const name = `${table}.${found.name}`;
      if (detail) changes.push({ kind: 'changed', element: 'column', name, detail });
      list.push(next(found, a));
    } else if (keep || !known.has(a.name.toLowerCase())) list.push(a);
    else changes.push({ kind: 'removed', element: 'column', name: `${table}.${a.name}` });
  }
  after.forEach((a, i) => {
    if (find(before, a.name)) return;
    changes.push({ kind: 'added', element: 'column', name: `${table}.${a.name}` });
    const previous = after[i - 1];
    const at = previous ? list.findIndex((x) => x.name === previous.name) + 1 : 0;
    list.splice(at, 0, next(a));
  });
  return { list, changes };
}

export function mergeIndexes(
  old: DiagramNode,
  fresh: DiagramNode,
  keep: boolean,
): Merged<EntityIndex> {
  const before = indexesOf(old);
  const after = indexesOf(fresh);
  const known = new Set(nodeMark(old)?.indexes ?? []);
  const wanted = new Set(after.map(indexKey));
  const have = new Set(before.map(indexKey));
  const changes: CodeChange[] = [];
  const change = (kind: 'added' | 'removed', i: EntityIndex) =>
    changes.push({ kind, element: 'index', name: `${fresh.text} (${i.columns.join(', ')})` });
  const list: EntityIndex[] = [];
  for (const i of before) {
    const key = indexKey(i);
    if (wanted.has(key)) list.push(after.find((a) => indexKey(a) === key) ?? i);
    else if (keep || !known.has(key)) list.push(i);
    else change('removed', i);
  }
  for (const i of after)
    if (!have.has(indexKey(i))) {
      change('added', i);
      list.push(i);
    }
  return { list, changes };
}
