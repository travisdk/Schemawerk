import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  amendLast,
  canRedo,
  canUndo,
  createHistory,
  discardLast,
  estimateTextWidth,
  execute,
  redo,
  serializeDocument,
  undo,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type History,
  type HistoryStep,
  type LayoutResult,
  type Rect,
  type TextMeasurer,
} from '@diagrammix/core';
import type { FileRef } from './platform';
import type { EditorDiagramType, EditorRegistry } from './types';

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
  startEdit(nodeId: string, initialText?: string): void;
  commitEdit(text: string): void;
  cancelEdit(): void;
  loadDocument(
    doc: DiagramDocument,
    file?: { name: string | null; ref: FileRef | null; dirty?: boolean },
  ): void;
  markSaved(doc: DiagramDocument, name: string, ref: FileRef | null): void;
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
    if (!type) throw new Error(`Ukendt diagramtype "${doc.diagramType}"`);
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
        editing: null,
      });
    };

    return {
      registry,
      measure,
      doc: initialDoc,
      type: initialType,
      layout: layoutFor(initialType, initialDoc),
      history: createHistory(),
      selection: initialType.defaultSelection(initialDoc),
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
            get().notify('error', `Handlingen kunne ikke udføres: ${(error as Error).message}`);
            return false;
          }
        }
        set({
          doc,
          history,
          layout: doc === state.doc ? state.layout : layoutFor(state.type, doc),
          selection,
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
        set({ selection: id });
      },

      startEdit(nodeId, initialText) {
        const { type, doc } = get();
        if (type.canEditText && !type.canEditText(doc, nodeId)) return;
        set({
          selection: nodeId,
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
          get().notify('error', (error as Error).message);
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
