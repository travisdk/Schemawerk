// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Rect } from '@schemawerk/core';
import { selectedIds } from './selection';
import type { Notice, EditorActions } from './store-types';
import type { StoreGet, StoreSet } from './document-slice';

let noticeCounter = 0;

type UiActions = Pick<
  EditorActions,
  | 'select'
  | 'setResizing'
  | 'toggleSelect'
  | 'selectMany'
  | 'startEdit'
  | 'notify'
  | 'dismissNotice'
  | 'setViewport'
  | 'setConnectionKind'
  | 'setHighlightMarker'
  | 'setMinimapShown'
>;

/**
 * UI-delen: markering, redigering af tekst, beskeder, lærredets udsnit, den valgte relationstype og
 * markørens fremhævning. Ingen af disse ændrer dokumentet.
 */
export function uiActions(set: StoreSet, get: StoreGet): UiActions {
  return {
    ...selectionActions(set, get),
    ...viewActions(set, get),
    setResizing: (resizing) => set({ resizing }),
  };
}

/** Markering og redigering af tekst (ingen af dem ændrer dokumentet). */
function selectionActions(
  set: StoreSet,
  get: StoreGet,
): Pick<UiActions, 'select' | 'toggleSelect' | 'selectMany' | 'startEdit'> {
  return {
    select(id) {
      if (get().editing) return;
      const { type, doc } = get();
      const group = id ? (type.selectionGroup?.(doc, id) ?? []) : [];
      set({ selection: id, multi: group.length > 1 ? [...group] : [] });
    },

    toggleSelect(id) {
      const state = get();
      if (state.editing) return;
      const current = selectedIds(state);
      if (current.includes(id)) {
        const rest = current.filter((x) => x !== id);
        set({ selection: rest.at(-1) ?? null, multi: rest.length > 1 ? rest : [] });
      } else {
        const next = [...current, id];
        set({ selection: id, multi: next.length > 1 ? next : [] });
      }
    },

    selectMany(ids) {
      if (get().editing) return;
      set({ selection: ids.at(-1) ?? null, multi: ids.length > 1 ? [...ids] : [] });
    },

    startEdit(nodeId, initialText) {
      const { type, doc } = get();
      if (type.canEditText && !type.canEditText(doc, nodeId)) return;
      set({
        selection: nodeId,
        multi: [],
        editing: { nodeId, fresh: false, ...(initialText !== undefined ? { initialText } : {}) },
      });
    },
  };
}

/** Beskeder, udsnit, relationstype og fremhævning af en markør. */
function viewActions(
  set: StoreSet,
  get: StoreGet,
): Pick<
  UiActions,
  | 'notify'
  | 'dismissNotice'
  | 'setViewport'
  | 'setConnectionKind'
  | 'setHighlightMarker'
  | 'setMinimapShown'
> {
  return {
    notify(kind, message) {
      const notice: Notice = { id: ++noticeCounter, kind, message };
      set({ notices: [...get().notices.slice(-3), notice] });
    },

    dismissNotice(id) {
      set({ notices: get().notices.filter((n) => n.id !== id) });
    },

    setViewport(viewport: Rect) {
      set({ viewport });
    },

    setConnectionKind(kind) {
      set({ connectionKind: kind });
    },

    setHighlightMarker(id) {
      set({ highlightMarker: id });
    },

    setMinimapShown(shown) {
      if (get().minimapShown !== shown) set({ minimapShown: shown });
    },
  };
}
