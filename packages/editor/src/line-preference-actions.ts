// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramType } from '@schemawerk/core';
import { withPreferredLines } from './line-preference';
import { getPreferences } from './preferences';
import type { EditorState } from './store';

/** Et nyt eller importeret dokument med linjeføringen fra Indstillinger (se line-preference.ts). */
export function preferredLines(state: EditorState, doc: DiagramDocument): DiagramDocument {
  const type = state.registry.get(doc.diagramType);
  return type ? withPreferredLines(type as DiagramType, doc, getPreferences().lines) : doc;
}
