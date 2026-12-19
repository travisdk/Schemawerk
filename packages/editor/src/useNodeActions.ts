// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback } from 'react';
import type { Rect } from '@schemawerk/core';
import { useEditorStore } from './context';

/** Kører en af typens handlinger på ét element (fx foldemærkaten i mind map). */
function useNodeAction(id: string) {
  const store = useEditorStore();
  return useCallback(
    (actionId: string) => {
      const state = store.getState();
      const ctx = { ...state.context(), selection: id };
      const action = state.type.actions?.find((a) => a.id === actionId);
      if (action?.isEnabled(ctx)) state.dispatch(action.run(ctx));
    },
    [id, store],
  );
}

/** Ny størrelse fra håndtagene, via typens `resizeNode`. */
function useResize(id: string) {
  const store = useEditorStore();
  return useCallback(
    (bounds: Rect) => {
      const state = store.getState();
      if (!state.type.resizeNode) return;
      state.dispatch(state.type.resizeNode({ ...state.context(), selection: id }, id, bounds));
    },
    [id, store],
  );
}

/** Det en nodekomponent kan kalde: ny størrelse og kør en handling. */
export function useNodeHandles(id: string) {
  return { onResize: useResize(id), onAction: useNodeAction(id) };
}
