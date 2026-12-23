// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext } from '@schemawerk/core';
import { useEditor, useEditorStore } from '../context';

/** Storens kontekst, opdateret når dokumentet, markeringen eller det åbne niveau ændrer sig. */
export function useEditorContext(): EditorContext {
  const store = useEditorStore();
  useEditor((s) => s.doc);
  useEditor((s) => s.selection);
  useEditor((s) => s.multi);
  useEditor((s) => s.scope);
  return store.getState().context();
}
