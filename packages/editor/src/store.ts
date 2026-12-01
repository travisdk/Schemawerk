// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  amendLast,
  canRedo,
  canUndo,
  createHistory,
  deleteElements,
  discardLast,
  estimateTextWidth,
  execute,
  existsIn,
  moveElements,
  redo,
  replaceDocument,
  serializeDocument,
  undo,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type History,
  type HistoryStep,
  type LayoutResult,
  type Point,
  type Rect,
  type TextMeasurer,
} from '@schemawerk/core';
import type { FileRef } from './platform';
import type { EditorDiagramType, EditorRegistry } from './types';
import { t } from './messages';
import { errorText } from './errors';

export interface EditingState {
  readonly nodeId: string;
  readonly initialText?: string;
  readonly fresh: boolean;
}

export interface Notice {
  readonly id: number;
  readonly kind: 'info' | 'error';
  readonly message: string;
}

export interface EditorState {
  readonly registry: EditorRegistry;
  readonly measure: TextMeasurer;
  readonly doc: DiagramDocument;
  readonly type: EditorDiagramType;
  readonly layout: LayoutResult;
  readonly history: History;
  readonly selection: string | null;
  /**
   * Alle markerede elementer når der er markeret mere end ét (ellers tom);
   * `selection` er det primære (senest valgte) af dem.
   */
  readonly multi: readonly string[];
  readonly editing: EditingState | null;
  /** Det senest gemte/indlæste dokument; bruges til at afgøre om der er ugemte ændringer. */
  readonly savedDoc: DiagramDocument | null;
  readonly fileName: string | null;
  readonly fileRef: FileRef | null;
  /** Tæller der øges hver gang et helt nyt dokument indlæses (bruges til "tilpas til skærm"). */
  readonly loadCount: number;
  readonly notices: readonly Notice[];
  /** Den synlige del af lærredet i diagramkoordinater. */
  readonly viewport: Rect | null;
  /** Den relationstype nye forbindelser får (frit placerede diagrammer). */
  readonly connectionKind: string | null;
  /** Velkomstskærmen vises (intet dokument valgt endnu); forsvinder når et dokument indlæses. */
  readonly welcome: boolean;
}

export interface EditorActions {
  context(): EditorContext;
  /** Udfører en effekt fra en diagramtype. Returnerer true hvis noget skete. */
  dispatch(effect: EditorEffect | null): boolean;
  undo(): void;
  redo(): void;
  select(id: string | null): void;
  /** Shift/Ctrl-klik: tilføj eller fjern et element fra markeringen. */
  toggleSelect(id: string): void;
  /** Markér flere elementer på én gang (markeringsfirkant, Ctrl+A). */
  selectMany(ids: readonly string[]): void;
  /**
   * Flytter flere noder (øverste venstre hjørne pr. id) som ét undo-trin, via
   * diagramtypens moveElements eller standardimplementeringen. Markeringen bevares.
   */
  moveElements(moves: ReadonlyMap<string, Point>, label: string): boolean;
  /** Sletter flere elementer som ét undo-trin; markeringen ryddes. */
  deleteElements(ids: readonly string[], label: string): boolean;
  startEdit(nodeId: string, initialText?: string): void;
  commitEdit(text: string): void;
  cancelEdit(): void;
  loadDocument(
    doc: DiagramDocument,
    file?: { name: string | null; ref: FileRef | null; dirty?: boolean },
  ): void;
  markSaved(doc: DiagramDocument, name: string, ref: FileRef | null): void;
  /**
   * Indlæser en ændring af den åbne fil udefra som ét undo-trin, bevarer visning og markering,
   * og regner dokumentet for gemt (det er det samme som filen). Skifter diagramtypen,
   * indlæses filen som et nyt dokument.
   */
  applyExternal(doc: DiagramDocument, label: string): void;
  /** Lukker dokumentet og viser velkomstskærmen (bekræftelse sker i file-actions). */
  showWelcome(): void;
  notify(kind: Notice['kind'], message: string): void;
  dismissNotice(id: number): void;
  setViewport(viewport: Rect): void;
  setConnectionKind(kind: string): void;
}

export type EditorStore = StoreApi<EditorState & EditorActions>;

export interface EditorStoreOptions {
  readonly registry: EditorRegistry;
  readonly initialDocument?: DiagramDocument;
  readonly initialFileName?: string | null;
  readonly initialDirty?: boolean;
  /** Start på velkomstskærmen i stedet for direkte i et tomt dokument. */
  readonly welcome?: boolean;
  readonly measure?: TextMeasurer;
}

let noticeCounter = 0;

/** De markerede elementer (ét eller flere). */
export function selectedIds(state: Pick<EditorState, 'selection' | 'multi'>): readonly string[] {
  if (state.multi.length > 0) return state.multi;
  return state.selection ? [state.selection] : [];
}

export function isDirty(state: Pick<EditorState, 'doc' | 'savedDoc'>): boolean {
  if (state.savedDoc === null) return true;
  if (state.doc === state.savedDoc) return false;
  const strip = (d: DiagramDocument) =>
    serializeDocument({ ...d, metadata: { ...d.metadata, modifiedAt: '' } });
  return strip(state.doc) !== strip(state.savedDoc);
}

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

  return createStore<EditorState & EditorActions>()((set, get) => {
    const layoutFor = (type: EditorDiagramType, doc: DiagramDocument) =>
      type.layout(doc, { measureText: measure });

    const validSelection = (
      type: EditorDiagramType,
      doc: DiagramDocument,
      wanted: string | null | undefined,
    ) =>
      wanted && (doc.nodes.some((n) => n.id === wanted) || doc.edges.some((e) => e.id === wanted))
        ? wanted
        : type.defaultSelection(doc);

    const applyStep = (step: HistoryStep, selection: string | null | undefined) => {
      const { type } = get();
      set({
        doc: step.doc,
        history: step.history,
        layout: layoutFor(type, step.doc),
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
        return state.dispatch(make(state.type, state.context(), (d) => layoutFor(state.type, d)));
      } catch (error) {
        state.notify('error', t('notice.actionFailed', { message: errorText(error) }));
        return false;
      }
    };

    return {
      registry,
      measure,
      doc: initialDoc,
      type: initialType,
      layout: layoutFor(initialType, initialDoc),
      history: createHistory(),
      selection: initialType.defaultSelection(initialDoc),
      multi: [],
      editing: null,
      savedDoc: options.initialDirty ? null : initialDoc,
      fileName: options.initialFileName ?? null,
      fileRef: null,
      loadCount: 0,
      notices: [],
      viewport: null,
      connectionKind: initialType.connectionKinds?.[0]?.id ?? null,
      welcome: options.welcome ?? false,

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
        // Ny markering fra effekten erstatter en flervalgsmarkering; ellers fjernes
        // elementer der ikke længere findes.
        let multi: readonly string[];
        if (effect.edit) multi = [];
        else if (effect.select !== undefined)
          multi =
            effect.select && effect.selectAlso?.length ? [effect.select, ...effect.selectAlso] : [];
        else
          multi = doc === state.doc ? state.multi : state.multi.filter((id) => existsIn(doc, id));
        if (multi.length < 2) multi = [];
        if (multi.length > 0 && selection && !multi.includes(selection))
          selection = multi[0] ?? null;
        set({
          doc,
          history,
          layout: doc === state.doc ? state.layout : layoutFor(state.type, doc),
          selection,
          multi,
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

      select(id) {
        if (get().editing) return;
        set({ selection: id, multi: [] });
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

      startEdit(nodeId, initialText) {
        const { type, doc } = get();
        if (type.canEditText && !type.canEditText(doc, nodeId)) return;
        set({
          selection: nodeId,
          multi: [],
          editing: { nodeId, fresh: false, ...(initialText !== undefined ? { initialText } : {}) },
        });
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
            layout: layoutFor(state.type, step.doc),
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
        const type = resolveType(doc);
        set({
          doc,
          type,
          layout: layoutFor(type, doc),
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

      markSaved(doc, name, ref) {
        const state = get();
        set({
          doc,
          savedDoc: doc,
          fileName: name,
          fileRef: ref,
          layout: doc === state.doc ? state.layout : layoutFor(state.type, doc),
        });
      },

      notify(kind, message) {
        const notice = { id: ++noticeCounter, kind, message };
        set({ notices: [...get().notices.slice(-3), notice] });
      },

      dismissNotice(id) {
        set({ notices: get().notices.filter((n) => n.id !== id) });
      },

      setViewport(viewport) {
        set({ viewport });
      },

      setConnectionKind(kind) {
        set({ connectionKind: kind });
      },
    };
  });
}
