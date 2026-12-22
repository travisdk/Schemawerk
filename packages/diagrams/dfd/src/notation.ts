// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setStyle, type Command, type DiagramDocument } from '@schemawerk/core';
import { DOCUMENT_STYLE } from '@schemawerk/diagram-common';
import { t } from './messages';

export type Notation = 'yourdon' | 'gane-sarson';
export const NOTATIONS: readonly Notation[] = ['yourdon', 'gane-sarson'];

/** Notationen gælder hele diagrammet og gemmes med dets øvrige valg; Yourdon/DeMarco er standard. */
export function notationOf(doc: DiagramDocument): Notation {
  return doc.styles[DOCUMENT_STYLE]?.notation === 'gane-sarson' ? 'gane-sarson' : 'yourdon';
}

export function setNotation(doc: DiagramDocument, notation: Notation): Command | null {
  if (notationOf(doc) === notation) return null;
  const current = doc.styles[DOCUMENT_STYLE] ?? {};
  return setStyle(DOCUMENT_STYLE, { ...current, notation }, t('command.notation'));
}
