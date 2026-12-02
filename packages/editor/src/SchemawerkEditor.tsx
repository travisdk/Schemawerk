// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './styles.css';
import { EditorShell } from './EditorShell';
import { DecorPreload } from './DecorPreload';
import { EditorStoreContext } from './context';
import { createCanvasMeasurer } from './measure';
import { createEditorStore } from './store';
import type { SchemawerkEditorProps } from './editor-types';

export type { EditorApi, EditorStatus, SchemawerkEditorProps } from './editor-types';

export function SchemawerkEditor(props: SchemawerkEditorProps) {
  const { registry, initialDocument, initialFileName, initialDirty, welcome } = props;
  const [store] = useState(() =>
    createEditorStore({
      registry,
      measure: createCanvasMeasurer(),
      ...(initialDocument ? { initialDocument } : {}),
      ...(initialFileName !== undefined ? { initialFileName } : {}),
      ...(initialDirty !== undefined ? { initialDirty } : {}),
      welcome: welcome ?? !initialDocument,
    }),
  );
  return (
    <EditorStoreContext.Provider value={store}>
      <ReactFlowProvider>
        <DecorPreload />
        <EditorShell {...props} store={store} />
      </ReactFlowProvider>
    </EditorStoreContext.Provider>
  );
}
