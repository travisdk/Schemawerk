// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { RelationStyle } from '@schemawerk/uml-common';
import { t } from './messages';

export const UML_CLASS_TYPE_ID = 'uml-class';
export const CLASS_NODE = 'uml.class';
/** Arvepilen: en klasse arver fra en anden. */
export const GENERALIZATION = 'uml.generalization';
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
    label: t('relation.association'),
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'none',
    labels: 'all',
    plantuml: '--',
    arrange: 'none',
  },
  'uml.directed-association': {
    label: t('relation.directedAssociation'),
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'arrow',
    labels: 'all',
    plantuml: '-->',
    arrange: 'none',
  },
  'uml.generalization': {
    label: t('relation.generalization'),
    hint: t('relation.generalizationHint'),
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'triangle',
    labels: 'none',
    plantuml: '--|>',
    arrange: 'up',
  },
  'uml.realization': {
    label: t('relation.realization'),
    hint: t('relation.realizationHint'),
    line: 'dashed',
    sourceEnd: 'none',
    targetEnd: 'triangle',
    labels: 'none',
    plantuml: '..|>',
    arrange: 'up',
  },
  'uml.dependency': {
    label: t('relation.dependency'),
    line: 'dashed',
    sourceEnd: 'none',
    targetEnd: 'arrow',
    labels: 'name',
    plantuml: '..>',
    arrange: 'none',
  },
  'uml.id-reference': {
    label: t('relation.idReference'),
    hint: t('relation.idReferenceHint'),
    line: 'dashed',
    sourceEnd: 'none',
    targetEnd: 'arrow',
    labels: 'all',
    // Samme pil som afhængighed; importen kender den på «id» i etiketten.
    plantuml: '..>',
    arrange: 'none',
  },
  'uml.aggregation': {
    label: t('relation.aggregation'),
    hint: t('relation.compositionHint'),
    line: 'solid',
    sourceEnd: 'diamond',
    targetEnd: 'none',
    labels: 'all',
    plantuml: 'o--',
    arrange: 'down',
  },
  'uml.composition': {
    label: t('relation.composition'),
    hint: t('relation.compositionHint'),
    line: 'solid',
    sourceEnd: 'filled-diamond',
    targetEnd: 'none',
    labels: 'all',
    plantuml: '*--',
    arrange: 'down',
  },
  [NOTE_LINK]: {
    label: t('relation.noteLink'),
    line: 'dashed',
    sourceEnd: 'none',
    targetEnd: 'none',
    labels: 'none',
    plantuml: '..',
    arrange: 'none',
  },
} as const satisfies Record<string, RelationDefinition>;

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
