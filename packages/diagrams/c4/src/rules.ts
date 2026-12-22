// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import { CONTAINER, COMPONENT, PERSON, SYSTEM, type BoundaryKind } from './constants';
import { byIdOf, isContainer, isSystem } from './model';

export type LevelKind = 'context' | 'container' | 'component';

/** Hvilket niveau et åbent scope er: systemkonteksten (null), et system eller en container. */
export function levelKindOf(doc: DiagramDocument, scope: string | null): LevelKind {
  const node = scope === null ? undefined : byIdOf(doc).get(scope);
  if (isSystem(node)) return 'container';
  if (isContainer(node)) return 'component';
  return 'context';
}

/** Elementtyperne der må oprettes på niveauet; hvert niveau har også det over sig. */
export function typesAt(kind: LevelKind): readonly string[] {
  if (kind === 'context') return [PERSON, SYSTEM];
  if (kind === 'container') return [PERSON, SYSTEM, CONTAINER];
  return [PERSON, SYSTEM, CONTAINER, COMPONENT];
}

/** Hvilken grænse der kan oprettes på et niveau (virksomhed, system eller container). */
export function boundaryKindAt(kind: LevelKind): BoundaryKind {
  if (kind === 'context') return 'enterprise';
  return kind === 'container' ? 'system' : 'container';
}

/** Elementet der oprettes med Insert og dobbeltklik på et tomt sted: det hyppigste på niveauet. */
export function defaultTypeAt(kind: LevelKind): string {
  if (kind === 'context') return SYSTEM;
  return kind === 'container' ? CONTAINER : COMPONENT;
}
