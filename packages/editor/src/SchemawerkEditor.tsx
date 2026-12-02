// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Over 250 linjer bevidst: editorens skal (lærred, værktøjslinje, tastatur, dialoger, udklipsholder og billeder)
// hænger sammen i ét komponenttræ med fælles tilstand; en opdeling ville sprede det uden at gøre det enklere.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './styles.css';
import {
  canRedo,
  canUndo,
  matchesKey,
  type CodeImportService,
  type DiagramDocument,
  type ColorChoice,
  type DiagramAction,
  type DiagramFragment,
  type ExampleRegistry,
  type KeyInput,
  type Point,
  type TextImport,
  setNodeData,
} from '@schemawerk/core';
import { Canvas, type CanvasHandle, type ContextTarget } from './Canvas';
import { ContextMenu } from './ContextMenu';
import { canvasMenuItems, elementMenuItems, fragmentOrigin } from './context-menu-items';
import { independentIds, nudgeOffset, originsOf, shifted } from './group';
import { EditorStoreContext, useEditor } from './context';
import {
  displayName,
  goHome,
  importText,
  newDocument,
  openDocument,
  openExample,
  saveDocument,
} from './file-actions';
import { exportDocument, type ExportKind } from './export-actions';
import { AboutDialog, type AboutInfo } from './AboutDialog';
import { ImportDialog } from './ImportDialog';
import { NoteDialog } from './NoteDialog';
import { CodeImportDialog } from './CodeImportDialog';
import { loadCodeImport } from './code-import-actions';
import { CodeExportDialog } from './CodeExportDialog';
import { BinaryImportDialog } from './BinaryImportDialog';
import { releaseUnusedAssetUrls } from './assets-view';
import { insertImage, removeImage } from './image-insert';
import { importBytes } from './file-actions';
import type { CodeExportService } from '@schemawerk/core';
import { PreferencesDialog } from './PreferencesDialog';
import {
  applyTheme,
  getLanguagePreference,
  setLanguagePreference,
  setPreferences,
  usePreferences,
  type Preferences,
} from './preferences';
import { createCanvasMeasurer } from './measure';
import { Icon } from './icons';
import { Dropdown, Menu, MenuEntry, type MenuItem } from './Menu';
import { Welcome } from './Welcome';
import type { FileRef, PlatformServices } from './platform';
import { useExternalChanges } from './external-changes';
import { createEditorStore, isDirty, selectedIds, type EditorStore } from './store';
import type { EditorRegistry } from './types';
import { t } from './messages';
import { isMac, MOD } from './platform-keys';

/** Handlinger værten (fx desktop-appens native menu) kan udløse. */
export interface EditorApi {
  newDocument(typeId?: string): Promise<boolean>;
  open(): Promise<boolean>;
  save(): Promise<boolean>;
  saveAs(): Promise<boolean>;
  exportAs(kind: ExportKind): Promise<boolean>;
  /** Vælger et billede fra disken og sætter det på den valgte node (som knappen i værktøjslinjen). */
  insertImage(): void;
  openImport(importerId?: string): void;
  /** Åbner dialogen der læser C#- og TypeScript-kode som diagram. */
  openCodeImport(): void;
  /** Åbner dialogen der eksporterer klassediagrammer, ER-diagrammer m.m. som kode. */
  openCodeExport(): void;
  undo(): void;
  redo(): void;
  fitToScreen(): void;
  /** Åbner Om-dialogen (navn, version, copyright, tredjepartslicenser). */
  openAbout(): void;
  /** Åbner Indstillinger (sprog, tema m.m.). */
  openPreferences(): void;
  /** Lukker dokumentet og viser velkomstskærmen (spørger ved ugemte ændringer). */
  goHome(): Promise<boolean>;
  /** Åbner et indbygget eksempel som et nyt, unavngivet dokument. */
  openExample(exampleId: string): Promise<boolean>;
  readonly store: EditorStore;
}

export interface EditorStatus {
  readonly title: string;
  readonly fileName: string | null;
  readonly dirty: boolean;
  readonly doc: DiagramDocument;
  /** Velkomstskærmen vises; doc er da kun en pladsholder. */
  readonly welcome: boolean;
}

export interface SchemawerkEditorProps {
  readonly registry: EditorRegistry;
  readonly platform: PlatformServices;
  readonly initialDocument?: DiagramDocument;
  readonly initialFileName?: string | null;
  readonly initialDirty?: boolean;
  /**
   * Start på velkomstskærmen (vælg diagramtype eller åbn en fil).
   * Standard: ja, når der ikke er et startdokument.
   */
  readonly welcome?: boolean;
  /** Versionen m.m. til Om-dialogen. */
  readonly about?: AboutInfo;
  /** Håndtér Ctrl/Cmd+N/O/S i editoren. Slås fra når værten har native menu-genveje. */
  readonly fileShortcuts?: boolean;
  /** Indbyggede eksempler (velkomstskærmen og menuen «Eksempler»). */
  readonly examples?: ExampleRegistry;
  /** Kodeimport (C#/TypeScript); indlæses først når dialogen åbnes. Uden den vises ingen kodeimport. */
  readonly codeImport?: () => Promise<CodeImportService>;
  /** Kodeeksport (C#/TypeScript/EF Core); indlæses først når dialogen åbnes. */
  readonly codeExport?: () => Promise<CodeExportService>;
  /** Diagramtyper der kan have billeder på elementer (fx mind map). Uden dem vises ingen billedhandlinger. */
  readonly imageDiagramTypes?: readonly string[];
  /** Diagramtyper der kan have noter (detaljetekst på et emne). */
  readonly noteDiagramTypes?: readonly string[];
  onReady?(api: EditorApi): void;
  onStatusChange?(status: EditorStatus): void;
}

/**
 * Udklipsholder for diagramelementer, delt mellem editorer i samme vindue.
 * Kopien skrives også (som JSON) til systemets udklipsholder når det tillades,
 * så den kan indsættes i et andet vindue.
 */
let clipboard: { fragment: DiagramFragment; text: string; pastes: number } | null = null;
const FRAGMENT_MARKER = 'schemawerkFragment';
/** Forskydning pr. indsættelse, så kopier ikke lægges oven i hinanden. */
const PASTE_OFFSET = 20;

function parseFragment(text: string): DiagramFragment | null {
  if (!text.includes(FRAGMENT_MARKER)) return null;
  try {
    const value = JSON.parse(text) as { [FRAGMENT_MARKER]?: DiagramFragment };
    const fragment = value[FRAGMENT_MARKER];
    return fragment && Array.isArray(fragment.nodes) && Array.isArray(fragment.edges)
      ? fragment
      : null;
  } catch {
    return null;
  }
}

/** Taster der ved flere markerede elementer anvendes på dem alle. */
const GROUP_KEYS = new Set([
  'Delete',
  'Backspace',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.closest('[role="dialog"]') !== null
  );
}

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
        <EditorShell {...props} store={store} />
      </ReactFlowProvider>
    </EditorStoreContext.Provider>
  );
}

function EditorShell({
  platform,
  about = { version: '' },
  fileShortcuts = true,
  examples,
  codeImport,
  codeExport,
  imageDiagramTypes,
  noteDiagramTypes,
  onReady,
  onStatusChange,
  store,
}: SchemawerkEditorProps & { store: EditorStore }) {
  const canvas = useRef<CanvasHandle>(null);
  const [importer, setImporter] = useState<TextImport | null>(null);
  const [binaryImporter, setBinaryImporter] = useState<TextImport | null>(null);
  const [codeService, setCodeService] = useState<CodeImportService | null>(null);
  const [exportService, setExportService] = useState<CodeExportService | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const preferences = usePreferences();
  useLayoutEffect(() => applyTheme(preferences.theme), [preferences.theme]);
  const doc = useEditor((s) => s.doc);
  const savedDoc = useEditor((s) => s.savedDoc);
  const fileName = useEditor((s) => s.fileName);
  const type = useEditor((s) => s.type);
  const registry = useEditor((s) => s.registry);
  const history = useEditor((s) => s.history);
  const selection = useEditor((s) => s.selection);
  const layout = useEditor((s) => s.layout);
  const notices = useEditor((s) => s.notices);
  const welcome = useEditor((s) => s.welcome);
  const dirty = useMemo(() => isDirty({ doc, savedDoc }), [doc, savedDoc]);
  const supportsImages = Boolean(imageDiagramTypes?.includes(type.id));
  const supportsNotes = Boolean(noteDiagramTypes?.includes(type.id));
  /** Emnet hvis note redigeres i dialogen (null når ingen dialog er åben). */
  const [noteFor, setNoteFor] = useState<string | null>(null);
  // Billeder der er fjernet fra dokumentet frigives (object URL'er).
  useEffect(() => releaseUnusedAssetUrls(doc), [doc]);
  const title = welcome ? t('title.welcome') : displayName(fileName, doc);

  const refocus = useCallback(() => canvas.current?.focus(), []);
  const after = useCallback(
    <T,>(promise: Promise<T>) =>
      promise.finally(() => {
        if (!document.querySelector('[role="dialog"]')) refocus();
      }),
    [refocus],
  );

  const allImporters = useMemo(
    () => registry.types.flatMap((t) => t.textImports ?? []),
    [registry],
  );

  const api = useMemo<EditorApi>(
    () => ({
      newDocument: (typeId) =>
        after(newDocument(store, platform, typeId ?? store.getState().type.id)),
      open: () => after(openDocument(store, platform)),
      save: () => after(saveDocument(store, platform, false)),
      saveAs: () => after(saveDocument(store, platform, true)),
      exportAs: (kind) => after(exportDocument(store, platform, kind)),
      insertImage: () => imageAction.current(),
      openImport: (importerId) => {
        const found = allImporters.find((i) => i.id === importerId) ?? allImporters[0];
        if (!found) return;
        if (found.binary) setBinaryImporter(found);
        else setImporter(found);
      },
      openCodeImport: () => void codeImport?.().then(setCodeService),
      openCodeExport: () => void codeExport?.().then(setExportService),
      undo: () => store.getState().undo(),
      redo: () => store.getState().redo(),
      fitToScreen: () => canvas.current?.fit(),
      openAbout: () => setAboutOpen(true),
      openPreferences: () => setPrefsOpen(true),
      goHome: () => goHome(store, platform),
      openExample: async (id) => {
        const example = examples?.get(id);
        return example ? after(openExample(store, platform, example)) : false;
      },
      store,
    }),
    [after, allImporters, codeImport, codeExport, examples, platform, store],
  );

  useEffect(() => {
    onReady?.(api);
  }, [api, onReady]);

  // Desktop: en ændring af den åbne fil fra et andet program indlæses som ét undo-trin.
  useExternalChanges(store, platform);

  useEffect(() => {
    onStatusChange?.({ title, fileName, dirty: !welcome && dirty, doc, welcome });
  }, [title, fileName, dirty, doc, welcome, onStatusChange]);

  // Når velkomstskærmen forlades, monteres lærredet; giv det fokus så tastaturet virker straks.
  useEffect(() => {
    if (welcome) return;
    const id = requestAnimationFrame(() => {
      if (!document.querySelector('[role="dialog"]')) refocus();
    });
    return () => cancelAnimationFrame(id);
  }, [welcome, refocus]);

  const pendingPaste = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Indsæt-billede-handlingen i API'et (sat efter at chooseImage er oprettet). */
  const imageAction = useRef<() => void>(() => undefined);
  /** Filen importteksten kom fra (så billeder ved siden af den kan findes). */
  const importBase = useRef<FileRef | null>(null);

  /** Sletter flere elementer som ét undo-trin (diagramtypens deleteElements eller Delete-tasten). */
  const deleteElements = useCallback(
    (ids: readonly string[], label: string) => store.getState().deleteElements(ids, label),
    [store],
  );

  /**
   * Indsætter et kopieret udsnit lidt forskudt (eller med øverste venstre
   * hjørne ved `at`); det indsatte markeres.
   */
  const pasteFragment = useCallback(
    (fragment: DiagramFragment, at?: Point) => {
      const state = store.getState();
      if (!state.type.paste || state.editing || state.welcome) return;
      let offset: Point;
      const origin = at ? fragmentOrigin(fragment) : null;
      if (at && origin) {
        offset = { x: at.x - origin.x, y: at.y - origin.y };
      } else {
        const step = clipboard && clipboard.fragment === fragment ? ++clipboard.pastes : 1;
        offset = { x: PASTE_OFFSET * step, y: PASTE_OFFSET * step };
      }
      const effect = state.type.paste(state.context(), fragment, offset);
      if (!effect) {
        state.notify('error', t('notice.cannotPaste'));
        return;
      }
      state.dispatch(effect);
    },
    [store],
  );

  /** Kopiér (eller klip) elementerne til udklipsholderen. */
  const copyElements = useCallback(
    (ids: readonly string[], cut: boolean): boolean => {
      const state = store.getState();
      const fragment = state.type.copy?.(state.doc, ids);
      if (!fragment) return false;
      const text = JSON.stringify({ [FRAGMENT_MARKER]: fragment });
      clipboard = { fragment, text, pastes: 0 };
      void navigator.clipboard?.writeText(text).catch(() => undefined);
      if (cut) deleteElements(ids, t('command.cut'));
      else state.notify('info', t('notice.copied', { count: ids.length }));
      return true;
    },
    [deleteElements, store],
  );

  /** Dupliker: en forskudt kopi, uden at røre udklipsholderen. */
  const duplicateElements = useCallback(
    (ids: readonly string[]): boolean => {
      const state = store.getState();
      const fragment = state.type.copy?.(state.doc, ids);
      if (!fragment) return false;
      pasteFragment(fragment);
      return true;
    },
    [pasteFragment, store],
  );

  const [contextMenu, setContextMenu] = useState<{
    readonly x: number;
    readonly y: number;
    readonly label: string;
    readonly items: readonly MenuItem[];
  } | null>(null);

  const closeContextMenu = useCallback(() => {
    setContextMenu(null);
    // Fokus tilbage til lærredet, medmindre menupunktet åbnede en dialog eller redigering.
    requestAnimationFrame(() => {
      // En ny menu kan være åbnet i mellemtiden (fx Esc og straks Shift+F10).
      if (document.querySelector('.dmx-context-menu')) return;
      const active = document.activeElement;
      if (active && active !== document.body && active.closest('.dmx-context-menu') === null)
        return;
      canvas.current?.focus();
    });
  }, []);

  /** Bygger og åbner højreklikmenuen for et element (den aktuelle markering) eller for lærredet. */
  /** Vælger et billede fra disken og sætter det på den valgte node. */
  const chooseImage = useCallback(async () => {
    const picked = await platform.openBinaryFile?.([
      { name: t('image.filter'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'] },
    ]);
    if (picked)
      await insertImage(store, new Blob([picked.bytes as BlobPart]), store.getState().selection);
    refocus();
  }, [platform, refocus, store]);
  useEffect(() => {
    imageAction.current = () => void chooseImage();
  }, [chooseImage]);

  const openContextMenu = useCallback(
    (target: ContextTarget) => {
      const state = store.getState();
      const items =
        target.kind === 'pane'
          ? canvasMenuItems(state, target.point, {
              paste: (at) => clipboard && pasteFragment(clipboard.fragment, at),
              canPaste: Boolean(clipboard && state.type.paste),
              fit: () => canvas.current?.fit(),
            })
          : elementMenuItems(state, {
              startEdit: (id) => store.getState().startEdit(id),
              copy: (ids, cut) => copyElements(ids, cut),
              duplicate: (ids) => duplicateElements(ids),
              paste: () => clipboard && pasteFragment(clipboard.fragment),
              canPaste: Boolean(clipboard && state.type.paste),
              remove: (ids) => deleteElements(ids, t('command.delete')),
              ...(supportsNotes ? { note: { edit: (id: string) => setNoteFor(id) } } : {}),
              ...(supportsImages
                ? {
                    image: {
                      choose: (id: string) => {
                        store.getState().select(id);
                        void chooseImage();
                      },
                      remove: (id: string) => removeImage(store, id),
                      has: (id: string) =>
                        Boolean(store.getState().doc.nodes.find((n) => n.id === id)?.data.image),
                    },
                  }
                : {}),
            });
      if (items.length === 0) return;
      setContextMenu({
        x: target.clientX,
        y: target.clientY,
        label: target.kind === 'pane' ? t('menu.canvas') : t('menu.element'),
        items,
      });
    },
    [
      chooseImage,
      copyElements,
      deleteElements,
      duplicateElements,
      pasteFragment,
      store,
      supportsImages,
      supportsNotes,
    ],
  );

  /** Menutasten eller Shift+F10: menuen for markeringen (eller lærredet). */
  const openContextMenuFromKeyboard = useCallback(() => {
    const state = store.getState();
    const id = state.selection;
    const at = id ? canvas.current?.clientPointOf(id) : null;
    if (id && at) {
      const center = canvas.current?.center();
      openContextMenu({
        kind: state.doc.edges.some((e) => e.id === id) ? 'edge' : 'node',
        id,
        clientX: at.x,
        clientY: at.y,
        point: center?.point ?? { x: 0, y: 0 },
      });
      return;
    }
    const center = canvas.current?.center();
    if (center)
      openContextMenu({
        kind: 'pane',
        id: null,
        clientX: center.client.x,
        clientY: center.client.y,
        point: center.point,
      });
  }, [openContextMenu, store]);

  // Tastatur: globale genveje først, derefter diagramtypens taster, til sidst "skriv for at redigere".
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isEditableTarget(e.target)) return;
      const state = store.getState();
      if (state.editing) return;
      const mod = isMac ? e.metaKey : e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && !e.altKey && !e.shiftKey && e.key === ',') {
        e.preventDefault();
        setPrefsOpen(true);
        return;
      }
      if (state.welcome) {
        // Intet dokument endnu: kun "Åbn" giver mening (Ny vælges på skærmen).
        if (fileShortcuts && mod && !e.altKey && !e.shiftKey && key === 'o') {
          e.preventDefault();
          void api.open();
        }
        return;
      }
      if (mod && !e.altKey) {
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          state.undo();
          return;
        }
        if ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) {
          e.preventDefault();
          state.redo();
          return;
        }
        if (fileShortcuts) {
          const action =
            key === 's'
              ? e.shiftKey
                ? api.saveAs
                : api.save
              : key === 'o'
                ? api.open
                : key === 'n'
                  ? api.newDocument
                  : null;
          if (action && !(key !== 's' && e.shiftKey)) {
            e.preventDefault();
            void action();
            return;
          }
        }
      }
      if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
        e.preventDefault();
        openContextMenuFromKeyboard();
        return;
      }
      const multiEnabled = state.type.multiSelect ?? Boolean(state.type.moveNode);
      const ids = selectedIds(state);
      if (mod && !e.altKey && !e.shiftKey && multiEnabled) {
        if (key === 'a') {
          e.preventDefault();
          state.selectMany(state.doc.nodes.map((n) => n.id));
          return;
        }
        if ((key === 'c' || key === 'x') && state.type.copy && ids.length > 0) {
          if (copyElements(ids, key === 'x')) {
            e.preventDefault();
            return;
          }
        }
        if (key === 'd' && state.type.copy && ids.length > 0) {
          e.preventDefault();
          duplicateElements(ids);
          return;
        }
        if (key === 'v' && state.type.paste && clipboard) {
          // Systemets indsæt-hændelse kommer normalt lige efter; ellers bruges editorens egen kopi.
          if (pendingPaste.current) clearTimeout(pendingPaste.current);
          pendingPaste.current = setTimeout(() => {
            pendingPaste.current = null;
            if (clipboard) pasteFragment(clipboard.fragment);
          }, 80);
          return;
        }
      }
      if (state.multi.length > 1) {
        if (e.key === 'Escape') {
          e.preventDefault();
          state.select(null);
          return;
        }
        const groupInput: KeyInput = { key: e.key, shift: e.shiftKey, mod, alt: e.altKey };
        const groupBinding = GROUP_KEYS.has(e.key)
          ? state.type.keyboard.find((b) => matchesKey(b, groupInput))
          : undefined;
        if (groupBinding) {
          e.preventDefault();
          if (e.key === 'Delete' || e.key === 'Backspace') {
            deleteElements(ids, t('command.delete'));
          } else {
            const nodeIds = independentIds(
              state.type,
              state.doc,
              ids.filter((id) => state.doc.nodes.some((n) => n.id === id)),
            );
            const probe = nodeIds[0];
            const relayout = (d: DiagramDocument) =>
              state.type.layout(d, { measureText: state.measure });
            const offset = probe
              ? nudgeOffset(groupBinding, state.context(), probe, relayout)
              : null;
            if (offset) {
              const moves = shifted(originsOf(state.layout, nodeIds), offset.x, offset.y);
              state.moveElements(moves, t('command.move'));
            }
          }
          return;
        }
      }
      if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return;
      const input: KeyInput = { key: e.key, shift: e.shiftKey, mod, alt: e.altKey };
      const binding = state.type.keyboard.find((b) => matchesKey(b, input));
      if (binding) {
        e.preventDefault();
        state.dispatch(binding.run(state.context()));
        return;
      }
      const printable =
        e.key.length === 1 && e.key !== ' ' && !mod && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (printable && state.selection && state.type.editOnType !== false) {
        e.preventDefault();
        state.startEdit(state.selection, e.key);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const state = store.getState();
      const image = supportsImages
        ? [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
        : undefined;
      if (image && !state.welcome && !state.editing) {
        e.preventDefault();
        void insertImage(store, image, state.selection);
        return;
      }
      const text = e.clipboardData?.getData('text/plain');
      if (!text || state.welcome || state.editing) return;
      // Tekst fra systemet: annullér editorens reserve-indsæt.
      if (pendingPaste.current) clearTimeout(pendingPaste.current);
      pendingPaste.current = null;
      const fragment = parseFragment(text);
      if (fragment && state.type.paste) {
        e.preventDefault();
        pasteFragment(clipboard?.text === text ? clipboard.fragment : fragment);
        return;
      }
      if (!state.type.pasteText) return;
      e.preventDefault();
      state.dispatch(state.type.pasteText(state.context(), text));
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [
    api,
    copyElements,
    deleteElements,
    duplicateElements,
    fileShortcuts,
    openContextMenuFromKeyboard,
    pasteFragment,
    store,
    supportsImages,
  ]);

  const connectionKind = useEditor((s) => s.connectionKind);
  const ctx = { doc, layout, selection };
  const selectedKind = type.selectedConnectionKind?.(ctx) ?? null;
  const shownKind = selectedKind ?? connectionKind;
  const kindLabel = type.connectionKinds?.find((k) => k.id === shownKind)?.label ?? '';
  // Diagrammets standard-linjeføring (uafhængigt af hvad der er valgt).
  const documentLine = type.currentLineStyle?.({ ...ctx, selection: null }) ?? null;
  const lineLabel = type.lineStyles?.find((l) => l.id === documentLine)?.label ?? '';
  const currentColor = type.currentColor?.(ctx) ?? null;
  // Spørg typen direkte; uden canSetColor prøves farverne, men kun når markering eller dokument ændres.
  const colorEnabled = useMemo(() => {
    if (!type.setColor) return false;
    const probe = { doc, layout, selection };
    if (type.canSetColor) return type.canSetColor(probe);
    return Boolean(type.colorChoices?.some((c) => type.setColor?.(probe, c.id) != null));
  }, [type, doc, layout, selection]);

  // Eksemplerne i menuen: grupperet efter diagramtype i registerets rækkefølge.
  const exampleItems: MenuItem[] = registry.types.flatMap((type) =>
    (examples?.forType(type.id) ?? []).map((example, i) => ({
      id: example.id,
      label: example.title(),
      description: example.description(),
      ...(i === 0 ? { section: type.displayName } : {}),
      onSelect: () => void api.openExample(example.id),
    })),
  );

  const newItems: MenuItem[] = registry.types.map((t) => ({
    id: t.id,
    label: t.displayName,
    ...(t.icon ? { icon: t.icon } : {}),
    ...(t.description ? { description: t.description } : {}),
    onSelect: () => void api.newDocument(t.id),
  }));
  const exportItems: MenuItem[] = [
    ...(codeExport
      ? [
          {
            id: 'code',
            label: t('code.exportMenu'),
            icon: 'code',
            section: t('export.codeSection'),
            onSelect: () => api.openCodeExport(),
          },
        ]
      : []),
    ...(type.renderSvg
      ? [
          {
            id: 'svg',
            label: t('export.svg'),
            icon: 'download',
            section: t('export.imageSection'),
            hint: '.svg',
            onSelect: () => void api.exportAs('svg'),
          },
          {
            id: 'png',
            label: t('export.png'),
            icon: 'download',
            hint: '.png',
            onSelect: () => void api.exportAs('png'),
          },
        ]
      : []),
    ...(type.textExports ?? []).map((x, i) => ({
      id: `text:${x.id}`,
      label: x.label,
      icon: 'list-tree',
      ...(i === 0 ? { section: t('export.textSection') } : {}),
      hint: `.${x.extension}`,
      onSelect: () => void api.exportAs(`text:${x.id}`),
    })),
  ];

  const runAction = (action: DiagramAction) => {
    const state = store.getState();
    if (state.multi.length > 1 && action.shortcut === 'Delete') {
      deleteElements(state.multi, action.label);
      refocus();
      return;
    }
    state.dispatch(action.run(state.context()));
    if (!store.getState().editing) refocus();
  };
  const actionEntries = groupActions(type.actions ?? []);

  const importDialog = importer && (
    <ImportDialog
      importer={importer}
      onClose={() => {
        setImporter(null);
        refocus();
      }}
      onPickFile={async () => {
        const file = await platform.openTextFile([
          { name: importer.label, extensions: importer.extensions },
        ]);
        importBase.current = file?.ref ?? null;
        return file?.text ?? null;
      }}
      onImport={(text) => {
        setImporter(null);
        const base = importBase.current;
        importBase.current = null;
        void after(importText(store, platform, text, importer.id, base));
      }}
    />
  );

  const codeDialog = codeService && (
    <CodeImportDialog
      service={codeService}
      platform={platform}
      onImport={(result) => loadCodeImport(store, platform, result)}
      onClose={() => {
        setCodeService(null);
        refocus();
      }}
    />
  );

  const exportDialog = exportService && (
    <CodeExportDialog
      service={exportService}
      diagramType={type.id}
      doc={doc}
      platform={platform}
      onClose={() => {
        setExportService(null);
        refocus();
      }}
    />
  );

  const binaryDialog = binaryImporter && (
    <BinaryImportDialog
      importer={binaryImporter}
      platform={platform}
      onClose={() => {
        setBinaryImporter(null);
        refocus();
      }}
      onImport={(file, sheet) => {
        setBinaryImporter(null);
        void after(importBytes(store, platform, file.bytes, binaryImporter, sheet));
      }}
    />
  );

  const noteDialog = noteFor !== null && (
    <NoteDialog
      initial={String(store.getState().doc.nodes.find((n) => n.id === noteFor)?.data.note ?? '')}
      onSave={(text) => {
        const trimmed = text.trim() === '' ? undefined : text;
        store.getState().dispatch({
          command: setNodeData(noteFor, 'note', trimmed, t('note.command')),
        });
        setNoteFor(null);
        refocus();
      }}
      onClose={() => {
        setNoteFor(null);
        refocus();
      }}
    />
  );

  const aboutDialog = aboutOpen && (
    <AboutDialog
      info={about}
      onClose={() => {
        setAboutOpen(false);
        refocus();
      }}
    />
  );

  const savePreferences = (next: Preferences, language: string) => {
    setPreferences(next);
    setPrefsOpen(false);
    if (language !== getLanguagePreference()) {
      setLanguagePreference(language);
      // Tekster som diagramtypernes navne beregnes ved opstart, så sproget skifter ved
      // genindlæsning. Med ugemte ændringer venter det til næste start.
      const state = store.getState();
      if (state.welcome || !isDirty(state)) {
        window.location.reload();
        return;
      }
      state.notify('info', t('notice.languageOnRestart'));
    }
    refocus();
  };
  const preferencesDialog = prefsOpen && (
    <PreferencesDialog
      onSave={savePreferences}
      onClose={() => {
        setPrefsOpen(false);
        refocus();
      }}
    />
  );

  if (welcome) {
    return (
      <div className="dmx-app">
        <Welcome
          types={registry.types}
          importers={allImporters}
          {...(fileShortcuts ? { openShortcut: `${MOD}O` } : {})}
          onNew={(typeId) => void api.newDocument(typeId)}
          onOpen={() => void api.open()}
          onImport={(id) => api.openImport(id)}
          {...(examples
            ? {
                examples: examples.examples,
                onOpenExample: (id: string) => void api.openExample(id),
              }
            : {})}
          onAbout={() => api.openAbout()}
          onPreferences={() => api.openPreferences()}
        />
        <div className="dmx-notices" role="status" aria-live="polite">
          {notices.map((n) => (
            <NoticeView key={n.id} id={n.id} kind={n.kind} message={n.message} />
          ))}
        </div>
        {importDialog}
        {codeDialog}
        {exportDialog}
        {binaryDialog}
        {noteDialog}
        {aboutDialog}
        {preferencesDialog}
      </div>
    );
  }

  return (
    <div
      className="dmx-app"
      onDragOver={(e) => {
        if (supportsImages && [...e.dataTransfer.files].some((f) => f.type.startsWith('image/')))
          e.preventDefault();
      }}
      onDrop={(e) => {
        if (!supportsImages) return;
        const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
        if (!file) return;
        e.preventDefault();
        // Slippes på en node, sættes billedet på den; ellers vises en besked.
        const target = (e.target as HTMLElement).closest?.('[data-node-id]');
        void insertImage(store, file, target?.getAttribute('data-node-id') ?? null);
      }}
    >
      <header className="dmx-toolbar" role="toolbar" aria-label={t('toolbar.label')}>
        <div className="dmx-toolbar-row">
          <div className="dmx-brand" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" className="dmx-logo">
              <rect x="1" y="1" width="22" height="22" rx="6.5" />
              <circle cx="9" cy="12" r="2.6" />
              <path d="M11.4 10.9 C13.6 9 14.6 7.8 17.4 7.8 M11.4 13.1 C13.6 15 14.6 16.2 17.4 16.2" />
            </svg>
            <span>Schemawerk</span>
          </div>
          <div className="dmx-group">
            <ToolButton
              label={t('toolbar.home')}
              icon="home"
              iconOnly
              title={t('toolbar.homeTitle')}
              onClick={() => void api.goHome()}
            />
          </div>
          <div className="dmx-group">
            {newItems.length > 1 ? (
              <Menu
                label={t('toolbar.new')}
                icon="file-plus"
                items={newItems}
                wide
                onClose={refocus}
              />
            ) : (
              <ToolButton
                label={t('toolbar.new')}
                icon="file-plus"
                title={t('toolbar.newTitle', { shortcut: `${MOD}N` })}
                onClick={() => void api.newDocument()}
              />
            )}
            <ToolButton
              label={t('toolbar.open')}
              icon="folder-open"
              iconOnly
              title={t('toolbar.openTitle', { shortcut: `${MOD}O` })}
              onClick={() => void api.open()}
            />
            <ToolButton
              label={t('toolbar.save')}
              icon="save"
              iconOnly
              title={t('toolbar.saveTitle', { shortcut: `${MOD}S` })}
              onClick={() => void api.save()}
            />
            <ToolButton
              label={t('toolbar.saveAs')}
              icon="save-all"
              iconOnly
              title={t('toolbar.saveAsTitle', { shortcut: `${MOD}Shift+S` })}
              onClick={() => void api.saveAs()}
            />
            <Menu
              label={t('toolbar.export')}
              icon="download"
              items={exportItems}
              onClose={refocus}
            />
            {allImporters.length > 1 ? (
              <Menu
                label={t('toolbar.import')}
                icon="upload"
                items={[
                  ...allImporters.map((imp) => ({
                    id: imp.id,
                    label: imp.label,
                    icon: 'list-tree',
                    hint: `.${imp.extensions[0] ?? 'txt'}`,
                    onSelect: () => api.openImport(imp.id),
                  })),
                  ...(codeImport && platform.openSourceFiles
                    ? [
                        {
                          id: 'code',
                          label: t('code.menu'),
                          icon: 'code',
                          onSelect: () => api.openCodeImport(),
                        },
                      ]
                    : []),
                ]}
              />
            ) : allImporters.length === 1 ? (
              <ToolButton
                label={t('toolbar.import')}
                icon="upload"
                title={t('toolbar.importFrom', { format: allImporters[0]?.label ?? '' })}
                onClick={() => api.openImport()}
              />
            ) : null}
            {supportsImages && (
              <ToolButton
                label={t('toolbar.image')}
                icon="image"
                title={t('toolbar.imageTitle')}
                disabled={!selection}
                onClick={() => void chooseImage()}
              />
            )}
          </div>
          <div className="dmx-group">
            <ToolButton
              label={t('toolbar.undo')}
              icon="undo"
              iconOnly
              title={t('toolbar.undoTitle', { shortcut: `${MOD}Z` })}
              disabled={!canUndo(history)}
              onClick={() => {
                api.undo();
                refocus();
              }}
            />
            <ToolButton
              label={t('toolbar.redo')}
              icon="redo"
              iconOnly
              title={t('toolbar.redoTitle', { shortcut: `${MOD}Y` })}
              disabled={!canRedo(history)}
              onClick={() => {
                api.redo();
                refocus();
              }}
            />
          </div>
          <div className="dmx-title" title={title}>
            <Icon name={type.icon} />
            <span data-testid="document-title">{title}</span>
            {dirty && (
              <span
                className="dmx-dirty"
                aria-label={t('toolbar.unsaved')}
                title={t('toolbar.unsaved')}
              />
            )}
          </div>
          {exampleItems.length > 0 && (
            <Menu
              label={t('toolbar.examples')}
              icon="book-open"
              title={t('toolbar.examplesTitle')}
              items={exampleItems}
              align="end"
              wide
            />
          )}
          <ToolButton
            label={t('toolbar.settings')}
            icon="settings"
            iconOnly
            title={t('toolbar.settingsTitle', { shortcut: `${MOD},` })}
            onClick={() => api.openPreferences()}
          />
          <ToolButton
            label={t('toolbar.about')}
            icon="info"
            iconOnly
            title={t('toolbar.aboutTitle')}
            onClick={() => api.openAbout()}
          />
        </div>
        {/* Anden række: værktøjer for den aktuelle diagramtype. */}
        <div className="dmx-toolbar-row dmx-toolbar-tools">
          <div className="dmx-group dmx-actions">
            {actionEntries.map((entry) =>
              'group' in entry ? (
                <Menu
                  key={entry.group}
                  label={entry.group}
                  {...(entry.actions[0]?.icon ? { icon: entry.actions[0].icon } : {})}
                  items={entry.actions.map((action) => ({
                    id: action.id,
                    label: action.label,
                    ...(action.icon ? { icon: action.icon } : {}),
                    ...(action.shortcut ? { hint: action.shortcut } : {}),
                    ...(action.checked ? { checked: action.checked(ctx) } : {}),
                    disabled: !action.isEnabled(ctx),
                    onSelect: () => runAction(action),
                  }))}
                />
              ) : (
                <ToolButton
                  key={entry.action.id}
                  label={entry.action.label}
                  {...(entry.action.icon ? { icon: entry.action.icon } : {})}
                  title={
                    entry.action.shortcut
                      ? `${entry.action.label} (${entry.action.shortcut})`
                      : entry.action.label
                  }
                  disabled={!entry.action.isEnabled(ctx)}
                  {...(entry.action.checked ? { pressed: entry.action.checked(ctx) } : {})}
                  onClick={() => runAction(entry.action)}
                />
              ),
            )}
          </div>
          {type.connectionKinds && type.connectionKinds.length > 0 && (
            <div className="dmx-group">
              <Dropdown
                label={
                  <span className="dmx-kind-label">
                    <span className="dmx-kind-caption">{t('toolbar.relation')}</span>
                    {kindLabel}
                  </span>
                }
                ariaLabel={t('toolbar.relationAria', { kind: kindLabel })}
                icon="spline"
                title={
                  selectedKind ? t('toolbar.relationSelectedTitle') : t('toolbar.relationNewTitle')
                }
                popup="menu"
                panelRole="menu"
              >
                {(close) =>
                  type.connectionKinds?.map((kind) => (
                    <MenuEntry
                      key={kind.id}
                      radio
                      item={{
                        id: kind.id,
                        label: kind.label,
                        ...(kind.hint ? { hint: kind.hint } : {}),
                        checked: kind.id === shownKind,
                        onSelect: () => undefined,
                      }}
                      onClick={() => {
                        close();
                        const state = store.getState();
                        state.setConnectionKind(kind.id);
                        state.dispatch(
                          state.type.setConnectionKind?.(state.context(), kind.id) ?? null,
                        );
                        refocus();
                      }}
                    />
                  ))
                }
              </Dropdown>
            </div>
          )}
          {type.lineStyles && type.setLineStyle && (
            <div className="dmx-group">
              <Dropdown
                label={
                  <span className="dmx-kind-label">
                    <span className="dmx-kind-caption">{t('toolbar.lines')}</span>
                    {lineLabel}
                  </span>
                }
                ariaLabel={t('toolbar.linesAria', { style: lineLabel })}
                icon="route"
                title={t('toolbar.linesTitle')}
                popup="menu"
                panelRole="menu"
              >
                {(close) =>
                  type.lineStyles?.map((option) => (
                    <MenuEntry
                      key={option.id}
                      radio
                      item={{
                        id: option.id,
                        label: option.label,
                        checked: option.id === documentLine,
                        onSelect: () => undefined,
                      }}
                      onClick={() => {
                        close();
                        const state = store.getState();
                        state.dispatch(
                          state.type.setLineStyle?.(
                            { ...state.context(), selection: null },
                            option.id,
                          ) ?? null,
                        );
                        refocus();
                      }}
                    />
                  ))
                }
              </Dropdown>
            </div>
          )}
          {type.colorChoices && type.setColor && (
            <div className="dmx-group">
              <Dropdown
                label={
                  <>
                    <span
                      className="dmx-color-dot"
                      aria-hidden="true"
                      style={{ color: colorValue(type.colorChoices, currentColor) }}
                    />
                    {t('toolbar.color')}
                  </>
                }
                title={t('toolbar.colorTitle')}
                disabled={!colorEnabled}
                popup="true"
                panelRole="group"
                panelLabel={t('toolbar.colorPanel')}
                panelClassName="dmx-swatch-panel"
              >
                {(close) => (
                  <>
                    <div className="dmx-swatches">
                      {type.colorChoices?.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className="dmx-swatch"
                          aria-label={t('toolbar.colorAria', { color: c.label })}
                          title={c.label}
                          aria-pressed={currentColor === c.id}
                          style={{ color: `light-dark(${c.light}, ${c.dark})` }}
                          onClick={() => {
                            const state = store.getState();
                            state.dispatch(type.setColor?.(state.context(), c.id) ?? null);
                            close();
                            refocus();
                          }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="dmx-menu-item"
                      title={t('toolbar.autoColorTitle')}
                      onClick={() => {
                        const state = store.getState();
                        state.dispatch(type.setColor?.(state.context(), null) ?? null);
                        close();
                        refocus();
                      }}
                    >
                      {t('toolbar.autoColor')}
                    </button>
                  </>
                )}
              </Dropdown>
            </div>
          )}
        </div>
      </header>
      <main className="dmx-stage">
        <Canvas ref={canvas} onContextMenu={openContextMenu} />
        <div className="dmx-view-controls" role="group" aria-label={t('view.label')}>
          <button
            type="button"
            className="dmx-button dmx-icon-button"
            aria-label={t('view.zoomOut')}
            title={t('view.zoomOut')}
            onClick={() => canvas.current?.zoomOut()}
          >
            <Icon name="zoom-out" />
          </button>
          <button
            type="button"
            className="dmx-button dmx-icon-button"
            aria-label={t('view.zoomIn')}
            title={t('view.zoomIn')}
            onClick={() => canvas.current?.zoomIn()}
          >
            <Icon name="zoom-in" />
          </button>
          <button
            type="button"
            className="dmx-button"
            title={t('view.fitTitle')}
            onClick={() => {
              canvas.current?.fit();
              refocus();
            }}
          >
            <Icon name="maximize" />
            {t('view.fit')}
          </button>
        </div>
        {preferences.showHints && (
          <p className="dmx-hints" aria-hidden="true">
            {(type.actions ?? [])
              .filter((a) => a.shortcut)
              .map((a) => `${a.shortcut}: ${a.label.toLowerCase()}`)
              .concat(type.hints ?? [])
              .concat(
                (type.multiSelect ?? Boolean(type.moveNode))
                  ? [
                      t('hint.shiftClick'),
                      t('hint.marquee'),
                      ...(type.copy ? [t('hint.clipboard', { mod: MOD })] : []),
                      t('hint.rightClick'),
                      t('hint.pan'),
                    ]
                  : [],
              )
              .map((hint) => {
                const split = hint.indexOf(': ');
                const key = split > 0 ? hint.slice(0, split) : '';
                // Kun korte tastnavne (Insert, Alt+↑, Enter/F2) vises som taster.
                return key && key.length <= 12 ? (
                  <span key={hint} className="dmx-hint">
                    <kbd>{hint.slice(0, split)}</kbd>
                    {hint.slice(split + 2)}
                  </span>
                ) : (
                  <span key={hint} className="dmx-hint">
                    {hint}
                  </span>
                );
              })}
          </p>
        )}
        <div className="dmx-notices" role="status" aria-live="polite">
          {notices.map((n) => (
            <NoticeView key={n.id} id={n.id} kind={n.kind} message={n.message} />
          ))}
        </div>
      </main>
      {importDialog}
      {codeDialog}
      {exportDialog}
      {binaryDialog}
      {noteDialog}
      {aboutDialog}
      {preferencesDialog}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          label={contextMenu.label}
          items={contextMenu.items}
          onClose={closeContextMenu}
        />
      )}
    </div>
  );
}

/** Samler handlinger med samme gruppe (i den rækkefølge gruppen først optræder). */
function groupActions(
  actions: readonly DiagramAction[],
): ({ action: DiagramAction } | { group: string; actions: DiagramAction[] })[] {
  const result: ({ action: DiagramAction } | { group: string; actions: DiagramAction[] })[] = [];
  for (const action of actions) {
    if (!action.group) {
      result.push({ action });
      continue;
    }
    const existing = result.find((e) => 'group' in e && e.group === action.group);
    if (existing && 'group' in existing) existing.actions.push(action);
    else result.push({ group: action.group, actions: [action] });
  }
  return result;
}

function colorValue(choices: readonly ColorChoice[], id: string | null): string {
  const choice = choices.find((c) => c.id === id);
  return choice ? `light-dark(${choice.light}, ${choice.dark})` : 'var(--dmx-muted)';
}

function ToolButton(props: {
  label: string;
  title: string;
  icon?: string;
  /** Kun ikonet vises; navnet bliver det tilgængelige navn og står i værktøjstippet. */
  iconOnly?: boolean;
  disabled?: boolean;
  /** Til/fra-knap: om den er slået til. */
  pressed?: boolean;
  onClick(): void;
}) {
  const iconOnly = Boolean(props.iconOnly && props.icon);
  return (
    <button
      type="button"
      className={iconOnly ? 'dmx-button dmx-icon-button' : 'dmx-button'}
      title={props.title}
      aria-label={iconOnly ? props.label : undefined}
      disabled={props.disabled}
      aria-pressed={props.pressed}
      onClick={props.onClick}
    >
      <Icon name={props.icon} />
      {!iconOnly && props.label}
    </button>
  );
}

function NoticeView({
  id,
  kind,
  message,
}: {
  id: number;
  kind: 'info' | 'error';
  message: string;
}) {
  const dismiss = useEditor((s) => s.dismissNotice);
  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 3500);
    return () => clearTimeout(timer);
  }, [dismiss, id, kind]);
  return (
    <div className={`dmx-notice dmx-notice-${kind}`} onClick={() => dismiss(id)}>
      {message}
    </div>
  );
}
