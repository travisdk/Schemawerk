// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createStore } from 'zustand/vanilla';
import { createHistory, estimateTextWidth } from '@schemawerk/core';
import type { DiagramDocument } from '@schemawerk/core';
import { documentActions, layoutFor } from './document-slice';
import type { EditorDiagramType } from './types';
import { t } from './messages';
import { uiActions } from './ui-slice';
import type { EditorActions, EditorState, EditorStore, EditorStoreOptions } from './store-types';

export type {
  EditingState,
  EditorActions,
  EditorState,
  EditorStore,
  EditorStoreOptions,
  Notice,
} from './store-types';
export { isDirty } from './document-slice';
export { selectedIds } from './selection';

/** Opretter editorens store (dokument- og UI-delen i én store). */
export function createEditorStore(options: EditorStoreOptions): EditorStore {
  const { registry } = options;
  const measure = options.measure ?? estimateTextWidth;
  const resolveType = (doc: DiagramDocument): EditorDiagramType => {
    const type = registry.get(doc.diagramType);
    if (!type) throw new Error(t('error.unknownDiagramType', { type: doc.diagramType }));
    return type;
  };
  const initialDoc = options.initialDocument ?? registry.defaultType.createEmptyDocument();
  const initialType = resolveType(initialDoc);

  return createStore<EditorState & EditorActions>()((set, get) => ({
    registry,
    measure,
    // Dokument
    doc: initialDoc,
    type: initialType,
    layout: layoutFor(initialType, initialDoc, measure),
    history: createHistory(),
    savedDoc: options.initialDirty ? null : initialDoc,
    fileName: options.initialFileName ?? null,
    fileRef: null,
    loadCount: 0,
    // UI
    selection: initialType.defaultSelection(initialDoc),
    scope: null,
    multi: [],
    resizing: null,
    editing: null,
    notices: [],
    viewport: null,
    connectionKind: initialType.connectionKinds?.[0]?.id ?? null,
    highlightMarker: null,
    iconTarget: null,
    minimapShown: false,
    welcome: options.welcome ?? false,
    ...documentActions(set, get, { measure, resolveType }),
    ...uiActions(set, get),
  }));
}
