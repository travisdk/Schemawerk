// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { CrowsFoot } from '@schemawerk/diagram-common';
import { t } from './messages';

export const ER_TYPE_ID = 'er';
export const ENTITY_NODE = 'er.entity';
/** Identificerende relation: barnets nøgle indeholder forælderens (fuldt optrukket). */
export const IDENTIFYING = 'er.identifying';
/** Ikke-identificerende relation (stiplet). */
export const NON_IDENTIFYING = 'er.non-identifying';

/** Kardinaliteten i den ene ende af en relation (crow's foot). */
export type Cardinality = CrowsFoot;

export const CARDINALITIES: readonly Cardinality[] = [
  'one',
  'zero-or-one',
  'one-or-more',
  'zero-or-more',
];

/** Standard for en ny relation: kilden (barnet med fremmednøglen) mange, målet præcis én. */
export const DEFAULT_SOURCE_CARDINALITY: Cardinality = 'zero-or-more';
export const DEFAULT_TARGET_CARDINALITY: Cardinality = 'one';
/**
 * Standard for en nyoprettet relation: tegnes fra primærnøglen (start) til fremmednøglen (slut),
 * altså én ved start og nul eller mange ved slut. Relationer uden kardinalitet i filen læses
 * stadig med DEFAULT_*, så gamle dokumenter ikke ændrer betydning.
 */
export const NEW_SOURCE_CARDINALITY: Cardinality = 'one';
export const NEW_TARGET_CARDINALITY: Cardinality = 'zero-or-more';

export function isCardinality(value: unknown): value is Cardinality {
  return typeof value === 'string' && (CARDINALITIES as readonly string[]).includes(value);
}

export function cardinalityLabel(c: Cardinality): string {
  return t(`cardinality.${c}`);
}

export function isRelationship(type: string): boolean {
  return type === IDENTIFYING || type === NON_IDENTIFYING;
}

/** Relationstyperne brugeren vælger mellem, når en forbindelse trækkes. */
export const ER_CONNECTION_KINDS: readonly ConnectionKind[] = [
  {
    id: NON_IDENTIFYING,
    label: t('relation.nonIdentifying'),
    hint: t('relation.nonIdentifyingHint'),
  },
  { id: IDENTIFYING, label: t('relation.identifying'), hint: t('relation.identifyingHint') },
];
