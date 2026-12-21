// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  amendLast,
  createHistory,
  deleteElements,
  execute,
  moveElements,
  replaceDocument,
  serializeDocument,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type LayoutResult,
  type TextMeasurer,
} from '@schemawerk/core';
import { errorText } from './errors';
import { t } from './messages';
import type { FileRef } from './platform';
import { historyActions } from './history-actions';
import { openScope } from './level-scope';
import { nextSelection, validSelection } from './selection';
import type { EditorActions, EditorState } from './store-types';
import type { EditorDiagramType } from './types';
import { followUpOf } from './editing-state';

export type StoreSet = (partial: Partial<EditorState & EditorActions>) => void;
export type StoreGet = () => EditorState & EditorActions;

/** Det dokumentdelen har brug for fra opsætningen af storen. */
export interface DocumentDeps {
  readonly measure: TextMeasurer;
  /** Diagramtypen for et dokument; kaster en fejl hvis den ikke findes. */
  resolveType(doc: DiagramDocument): EditorDiagramType;
}

/** Viser handlingens besked, før den udføres. */
function announcing(state: EditorState & EditorActions, { notice }: EditorEffect) {
  if (notice) state.notify('info', notice);
  return state;
}

export function layoutFor(
  type: EditorDiagramType,
  doc: DiagramDocument,
  measure: TextMeasurer,
  scope: string | null = null,
): LayoutResult {
  return type.layout(doc, { measureText: measure, scope });
}

/** Ugemte ændringer: dokumentet er forskelligt fra det gemte, ignoreret modifiedAt. */
export function isDirty(state: Pick<EditorState, 'doc' | 'savedDoc'>): boolean {
  if (state.savedDoc === null) return true;
  if (state.doc === state.savedDoc) return false;
  const strip = (d: DiagramDocument) =>
    serializeDocument({ ...d, metadata: { ...d.metadata, modifiedAt: '' } });
  return strip(state.doc) !== strip(state.savedDoc);
}

/** Den valgte og alle markerede (også når kun ét element er valgt). */
const selectionOf = ({ selection, multi }: Pick<EditorState, 'selection' | 'multi'>) => ({
  selection,
  selected: multi.length > 0 ? multi : selection ? [selection] : [],
});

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
  | 'moveElements'
  | 'deleteElements'
  | 'commitEdit'
  | 'loadDocument'
  | 'markSaved'
  | 'applyExternal'
  | 'showWelcome'
> &
  Pick<EditorActions, 'undo' | 'redo' | 'cancelEdit'> {
  const layoutOf = (type: EditorDiagramType, doc: DiagramDocument, scope = get().scope) =>
    layoutFor(type, doc, deps.measure, scope);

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
    ...historyActions(set, get, layoutOf),

    context() {
      const { doc, layout, viewport, connectionKind, scope } = get();
      return {
        doc,
        layout,
        ...selectionOf(get()),
        connectionKind,
        scope,
        ...(viewport ? { viewport } : {}),
      };
    },

    dispatch(effect) {
      if (!effect) return false;
      const state = announcing(get(), effect);
      let { doc, history } = state;
      let selection = effect.select !== undefined ? effect.select : state.selection;
      if (effect.scope !== undefined && effect.select === undefined) selection = null;
      if (effect.edit) selection = effect.edit.nodeId;
      if (effect.command) {
        try {
          ({ doc, history } = execute(doc, history, effect.command, {
            selectionBefore: state.selection,
            selectionAfter: selection,
            scope: state.scope,
          }));
        } catch (error) {
          get().notify('error', t('notice.actionFailed', { message: errorText(error) }));
          return false;
        }
      }
      const next = nextSelection(state, doc, effect, selection);
      const scope = openScope(doc, effect.scope !== undefined ? effect.scope : state.scope);
      set({
        doc,
        history,
        scope,
        layout:
          doc === state.doc && scope === state.scope
            ? state.layout
            : layoutOf(state.type, doc, scope),
        selection: next.selection,
        multi: next.multi,
        ...followUpOf(effect),
      });
      return true;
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
        const meta = { selectionAfter: editing.nodeId, scope: state.scope };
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

    loadDocument(doc, file) {
      const type = deps.resolveType(doc);
      set({
        doc,
        type,
        scope: null,
        layout: layoutOf(type, doc, null),
        history: createHistory(),
        selection: type.defaultSelection(doc),
        multi: [],
        ...followUpOf({}),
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
      const { doc: next, scope } = get();
      set({ savedDoc: next, selection: validSelection(state.type, next, state.selection, scope) });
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
