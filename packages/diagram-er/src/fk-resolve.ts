// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge, DiagramNode } from '@schemawerk/core';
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
