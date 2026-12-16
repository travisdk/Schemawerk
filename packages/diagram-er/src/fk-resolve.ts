// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { attributesOf } from './entity';
import { guessForeignKey } from './fk-guess';
import { fkChildEnd } from './cardinality';

/** Værdien af `data.foreignKey` på en relation, når brugeren har valgt «Ingen» (så navnet ikke kobler igen). */
export const NO_FOREIGN_KEY = 'none';

export const hasNoForeignKey = (edge: DiagramEdge) => edge.data.foreignKey === NO_FOREIGN_KEY;

export interface ResolvedForeignKey {
  /** Den ende af relationen, der har fremmednøglen. */
  readonly side: 'source' | 'target';
  readonly columns: string[];
  readonly references: string[];
}

function linked(
  edgeId: string,
  source: DiagramNode,
  target: DiagramNode,
): ResolvedForeignKey | null {
  for (const [side, holder, other] of [
    ['source', source, target],
    ['target', target, source],
  ] as const) {
    const own = attributesOf(holder).filter((a) => a.relation === edgeId);
    if (own.length === 0) continue;
    const keys = attributesOf(other)
      .filter((a) => a.pk)
      .map((a) => a.name);
    return {
      side,
      columns: own.map((a) => a.name),
      references: own.map((a, i) => a.references ?? keys[i] ?? keys[0] ?? 'id'),
    };
  }
  return null;
}

/**
 * Relationens fremmednøgle: den kolonne brugeren har koblet, ellers den kolonne i «mange»-tabellen, hvis navn
 * svarer til forælderen (customer_id, customerId, også for Customers). Er «Ingen» valgt, er der ingen. Den ene
 * regel bruges af tegningen, menuen og eksporten, så en ældre fil og en kolonne tilføjet bagefter virker.
 */
export function resolveForeignKey(
  edge: DiagramEdge,
  source: DiagramNode,
  target: DiagramNode,
): ResolvedForeignKey | null {
  const own = linked(edge.id, source, target);
  if (own) return own;
  if (hasNoForeignKey(edge)) return null;
  const side = fkChildEnd(edge);
  const [child, parent] = side === 'source' ? [source, target] : [target, source];
  const guess = guessForeignKey(child, parent, edge.id);
  return guess ? { side, columns: guess.columns, references: guess.references } : null;
}

/**
 * Rækken en ende af relationen hører til: fremmednøglens kolonne hos barnet og den nøgle den peger på
 * hos forælderen. null hvis relationen ikke er koblet til en kolonne i den ende.
 */
export function rowIndexFor(
  doc: DiagramDocument,
  edge: DiagramEdge,
  end: 'source' | 'target',
): number | null {
  const [from, to] = [edge.source, edge.target].map((id) => doc.nodes.find((n) => n.id === id));
  const holder = end === 'source' ? from : to;
  const fk = from && to ? resolveForeignKey(edge, from, to) : null;
  if (!fk || !holder) return null;
  const column = fk.side === end ? fk.columns[0] : fk.references[0];
  const index = attributesOf(holder).findIndex((a) => a.name === column);
  return index < 0 ? null : index;
}
