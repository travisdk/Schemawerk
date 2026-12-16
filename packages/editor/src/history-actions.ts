// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  canRedo,
  canUndo,
  discardLast,
  redo,
  undo,
  type DiagramDocument,
  type HistoryStep,
  type LayoutResult,
} from '@schemawerk/core';
import type { StoreGet, StoreSet } from './document-slice';
import { scopeAfter } from './level-scope';
import { validSelection } from './selection';
import type { EditorActions } from './store-types';
import type { EditorDiagramType } from './types';

type LayoutOf = (
  type: EditorDiagramType,
  doc: DiagramDocument,
  scope?: string | null,
) => LayoutResult;

/** Fortryd, gentag og afbrudt redigering: de går baglæns og forlæns i historikken. */
export function historyActions(
  set: StoreSet,
  get: StoreGet,
  layoutOf: LayoutOf,
): Pick<EditorActions, 'undo' | 'redo' | 'cancelEdit'> {
  const applyStep = (step: HistoryStep, selection: string | null | undefined) => {
    const { type } = get();
    const scope = scopeAfter(type, step.doc, step.entry.meta.scope, selection);
    set({
      doc: step.doc,
      history: step.history,
      scope,
      layout: layoutOf(type, step.doc, scope),
      selection: validSelection(type, step.doc, selection, scope),
      multi: [],
      editing: null,
    });
  };

  return {
    undo() {
      const state = get();
      if (state.editing) state.cancelEdit();
      const current = get();
      if (!canUndo(current.history)) return;
      const step = undo(current.doc, current.history);
      if (step) applyStep(step, step.entry.meta.selectionBefore);
    },

    redo() {
      const state = get();
      if (state.editing) state.cancelEdit();
      const current = get();
      if (!canRedo(current.history)) return;
      const step = redo(current.doc, current.history);
      if (step) applyStep(step, step.entry.meta.selectionAfter);
    },

    cancelEdit() {
      const state = get();
      const editing = state.editing;
      if (!editing) return;
      if (editing.fresh) {
        const step = discardLast(state.doc, state.history);
        if (step) {
          applyStep(step, step.entry.meta.selectionBefore);
          return;
        }
      }
      set({ editing: null });
    },
  };
}
