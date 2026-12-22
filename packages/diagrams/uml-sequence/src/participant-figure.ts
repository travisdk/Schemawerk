// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';
import { SEQ_ACTOR_NODE } from './constants';
import { participantRole } from './structure';

/** Hvilken figur hovedet tegnes med: aktøren og databasen står over navnet, de andre er kasser. */
export function figureOf(node: DiagramNode): 'actor' | 'database' | null {
  if (node.type === SEQ_ACTOR_NODE) return 'actor';
  return participantRole(node) === 'database' ? 'database' : null;
}

/** Deltagerens tegnemåde (`participantData().kind`). */
export const participantKind = (node: DiagramNode): 'participant' | 'actor' | 'database' =>
  figureOf(node) ?? 'participant';

/** En rolle uden egen figur står over navnet som «entity», «queue» osv. */
export function stereotypeOf(node: DiagramNode, figure: 'actor' | 'database' | null): string[] {
  const role = participantRole(node);
  return role && figure === null ? [`«${role}»`] : [];
}
