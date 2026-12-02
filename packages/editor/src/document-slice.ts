// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  amendLast,
  canRedo,
  canUndo,
  createHistory,
  deleteElements,
  discardLast,
  execute,
  moveElements,
  redo,
  replaceDocument,
  serializeDocument,
  undo,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type HistoryStep,
  type LayoutResult,
  type TextMeasurer,
} from '@schemawerk/core';
import { errorText } from './errors';
import { t } from './messages';
import type { FileRef } from './platform';
import { nextSelection, validSelection } from './selection';
import type { EditorActions, EditorState } from './store-types';
import type { EditorDiagramType } from './types';

export type StoreSet = (partial: Partial<EditorState & EditorActions>) => void;
export type StoreGet = () => EditorState & EditorActions;

/** Det dokumentdelen har brug for fra opsætningen af storen. */
export interface DocumentDeps {
  readonly measure: TextMeasurer;
  /** Diagramtypen for et dokument; kaster en fejl hvis den ikke findes. */
  resolveType(doc: DiagramDocument): EditorDiagramType;
}

export function layoutFor(
  type: EditorDiagramType,
  doc: DiagramDocument,
  measure: TextMeasurer,
): LayoutResult {
  return type.layout(doc, { measureText: measure });
}

/** Ugemte ændringer: dokumentet er forskelligt fra det gemte, ignoreret modifiedAt. */
export function isDirty(state: Pick<EditorState, 'doc' | 'savedDoc'>): boolean {
  if (state.savedDoc === null) return true;
  if (state.doc === state.savedDoc) return false;
  const strip = (d: DiagramDocument) =>
    serializeDocument({ ...d, metadata: { ...d.metadata, modifiedAt: '' } });
  return strip(state.doc) !== strip(state.savedDoc);
}

/**
 * Dokumentdelen: alle ændringer af dokumentet, historikken og filen. Ændringer går gennem
 * kommandoer (execute/amendLast), så fortryd og gentag virker.
 */
export function documentActions(
  set: StoreSet,
  get: StoreGet,
  deps: DocumentDeps,
): Pick<
  EditorActions,
  | 'context'
  | 'dispatch'
  | 'undo'
  | 'redo'
  | 'moveElements'
  | 'deleteElements'
  | 'commitEdit'
  | 'cancelEdit'
  | 'loadDocument'
  | 'markSaved'
  | 'applyExternal'
  | 'showWelcome'
> {
  const layoutOf = (type: EditorDiagramType, doc: DiagramDocument) =>
    layoutFor(type, doc, deps.measure);

  const applyStep = (step: HistoryStep, selection: string | null | undefined) => {
    const { type } = get();
    set({
      doc: step.doc,
      history: step.history,
      layout: layoutOf(type, step.doc),
      selection: validSelection(type, step.doc, selection),
      multi: [],
      editing: null,
    });
  };

  /** Kører en flyt/slet af mange elementer og udfører resultatet som ét undo-trin. */
  const bulk = (
    make: (
      type: EditorDiagramType,
      ctx: EditorContext,
      relayout: (doc: DiagramDocument) => LayoutResult,
    ) => EditorEffect | null,
  ) => {
    if (get().editing) get().cancelEdit();
    const state = get();
    try {
      return state.dispatch(make(state.type, state.context(), (d) => layoutOf(state.type, d)));
    } catch (error) {
      state.notify('error', t('notice.actionFailed', { message: errorText(error) }));
      return false;
    }
  };

  return {
    context() {
      const { doc, layout, selection, viewport, connectionKind } = get();
      return {
        doc,
        layout,
        selection,
        connectionKind,
        ...(viewport ? { viewport } : {}),
      };
    },

    dispatch(effect) {
      if (!effect) return false;
      const state = get();
      let { doc, history } = state;
      let selection = effect.select !== undefined ? effect.select : state.selection;
      if (effect.edit) selection = effect.edit.nodeId;
      if (effect.command) {
        try {
          ({ doc, history } = execute(doc, history, effect.command, {
            selectionBefore: state.selection,
            selectionAfter: selection,
          }));
        } catch (error) {
          get().notify('error', t('notice.actionFailed', { message: errorText(error) }));
          return false;
        }
      }
      const next = nextSelection(state, doc, effect, selection);
      set({
        doc,
        history,
        layout: doc === state.doc ? state.layout : layoutOf(state.type, doc),
        selection: next.selection,
        multi: next.multi,
        editing: effect.edit
          ? {
              nodeId: effect.edit.nodeId,
              fresh: effect.edit.fresh ?? false,
              ...(effect.edit.initialText !== undefined
                ? { initialText: effect.edit.initialText }
                : {}),
            }
          : null,
      });
      return true;
    },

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

    moveElements(moves, label) {
      return bulk((type, ctx, relayout) => {
        const effect = moveElements(type, ctx, moves, relayout, label);
        // Markeringen bevares (en enkeltflytning ville ellers vælge det flyttede).
        return effect?.command ? { command: effect.command } : null;
      });
    },

    deleteElements(ids, label) {
      return bulk((type, ctx, relayout) => deleteElements(type, ctx, ids, relayout, label));
    },

    commitEdit(text) {
      const state = get();
      const editing = state.editing;
      if (!editing) return;
      const command = state.type.editText(state.context(), editing.nodeId, text);
      if (!command) {
        set({ editing: null });
        return;
      }
      try {
        const meta = { selectionAfter: editing.nodeId };
        const step = editing.fresh
          ? amendLast(state.doc, state.history, command, meta)
          : execute(state.doc, state.history, command, {
              ...meta,
              selectionBefore: editing.nodeId,
            });
        set({
          doc: step.doc,
          history: step.history,
          layout: layoutOf(state.type, step.doc),
          editing: null,
        });
      } catch (error) {
        set({ editing: null });
        get().notify('error', errorText(error));
      }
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

    loadDocument(doc, file) {
      const type = deps.resolveType(doc);
      set({
        doc,
        type,
        layout: layoutOf(type, doc),
        history: createHistory(),
        selection: type.defaultSelection(doc),
        multi: [],
        editing: null,
        savedDoc: file?.dirty ? null : doc,
        fileName: file?.name ?? null,
        fileRef: file?.ref ?? null,
        loadCount: get().loadCount + 1,
        welcome: false,
        connectionKind:
          type === get().type ? get().connectionKind : (type.connectionKinds?.[0]?.id ?? null),
      });
    },

    applyExternal(doc, label) {
      const state = get();
      if (doc.diagramType !== state.doc.diagramType) {
        state.loadDocument(doc, { name: state.fileName, ref: state.fileRef });
        return;
      }
      if (!state.dispatch({ command: replaceDocument(doc, label) })) return;
      // Markeringen bevares hvis elementet stadig findes; ellers typens standard.
      const { doc: next } = get();
      set({ savedDoc: next, selection: validSelection(state.type, next, state.selection) });
    },

    showWelcome() {
      const { doc } = get();
      set({
        welcome: true,
        // Dokumentet bliver en pladsholder: ikke "ugemt", så et nyt valg ikke spørger igen.
        savedDoc: doc,
        history: createHistory(),
        selection: null,
        multi: [],
        editing: null,
        fileName: null,
        fileRef: null,
      });
    },

    markSaved(doc: DiagramDocument, name: string, ref: FileRef | null) {
      const state = get();
      set({
        doc,
        savedDoc: doc,
        fileName: name,
        fileRef: ref,
        layout: doc === state.doc ? state.layout : layoutOf(state.type, doc),
      });
    },
  };
}
