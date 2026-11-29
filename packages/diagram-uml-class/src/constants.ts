// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { RelationStyle } from '@schemawerk/uml-common';

export const UML_CLASS_TYPE_ID = 'uml-class';
export const CLASS_NODE = 'uml.class';
export const NOTE_NODE = 'uml.note';
export const NOTE_LINK = 'uml.note-link';

export interface RelationDefinition extends RelationStyle {
  readonly label: string;
  readonly hint?: string;
  /** PlantUML-pil fra kilde til mål. */
  readonly plantuml: string;
  /** Hvordan relationen påvirker "Arrangér": målet over, under eller frit. */
  readonly arrange: 'up' | 'down' | 'none';
}

/**
 * UML-relationerne i et klassediagram. Kilde → mål følger trækretningen:
 * generalisering trækkes fra underklasse til overklasse, aggregering og
 * komposition fra helheden til delen.
 */
export const RELATIONS = {
  'uml.association': {
    label: 'Association',
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'none',
    labels: 'all',
    plantuml: '--',
    arrange: 'none',
  },
  'uml.directed-association': {
    label: 'Rettet association',
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'arrow',
    labels: 'all',
    plantuml: '-->',
    arrange: 'none',
  },
  'uml.generalization': {
    label: 'Generalisering',
    hint: 'underklasse → overklasse',
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'triangle',
    labels: 'none',
    plantuml: '--|>',
    arrange: 'up',
  },
  'uml.realization': {
    label: 'Realisering',
    hint: 'klasse → interface',
    line: 'dashed',
    sourceEnd: 'none',
    targetEnd: 'triangle',
    labels: 'none',
    plantuml: '..|>',
    arrange: 'up',
  },
  'uml.dependency': {
    label: 'Afhængighed',
    line: 'dashed',
    sourceEnd: 'none',
    targetEnd: 'arrow',
    labels: 'name',
    plantuml: '..>',
    arrange: 'none',
  },
  'uml.aggregation': {
    label: 'Aggregering',
    hint: 'helhed → del',
    line: 'solid',
    sourceEnd: 'diamond',
    targetEnd: 'none',
    labels: 'all',
    plantuml: 'o--',
    arrange: 'down',
  },
  'uml.composition': {
    label: 'Komposition',
    hint: 'helhed → del',
    line: 'solid',
    sourceEnd: 'filled-diamond',
    targetEnd: 'none',
    labels: 'all',
    plantuml: '*--',
    arrange: 'down',
  },
  [NOTE_LINK]: {
    label: 'Note-forbindelse',
    line: 'dashed',
    sourceEnd: 'none',
    targetEnd: 'none',
    labels: 'none',
    plantuml: '..',
    arrange: 'none',
  },
} as const satisfies Record<string, RelationDefinition>;

export type RelationKind = keyof typeof RELATIONS;

export function relationOf(type: string): RelationDefinition | undefined {
  return (RELATIONS as Record<string, RelationDefinition>)[type];
}

/** Retningen en relation giver til den lagdelte auto-arrangering. */
export function arrangeDirection(type: string): 'up' | 'down' | 'none' {
  return relationOf(type)?.arrange ?? 'none';
}

/** Relationer brugeren kan vælge mellem (note-forbindelser vælges automatisk). */
export const CLASS_CONNECTION_KINDS: readonly ConnectionKind[] = Object.entries(RELATIONS)
  .filter(([id]) => id !== NOTE_LINK)
  .map(([id, r]) => ({ id, label: r.label, ...('hint' in r ? { hint: r.hint } : {}) }));

/** Kendte stereotyper med særlig betydning (alle andre vises blot som «tekst»). */
export const STEREOTYPES = {
  interface: 'interface',
  abstract: 'abstract',
  enumeration: 'enumeration',
} as const;
