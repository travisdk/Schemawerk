// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import type { EditorDiagramType } from './types';

/** Underdiagrammet hvis dets element stadig findes (det kan være slettet); ellers øverste niveau. */
export function openScope(doc: DiagramDocument, scope: string | null): string | null {
  return scope && doc.nodes.some((n) => n.id === scope) ? scope : null;
}

/** Niveauet efter fortryd og gentag: dér hvor det markerede står, ellers dér hvor ændringen skete. */
export function scopeAfter(
  type: EditorDiagramType,
  doc: DiagramDocument,
  changedIn: string | null | undefined,
  selection: string | null | undefined,
): string | null {
  const selected = selection ? type.levels?.scopeOf(doc, selection) : undefined;
  return openScope(doc, selected !== undefined ? selected : (changedIn ?? null));
}
