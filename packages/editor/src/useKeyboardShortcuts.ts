// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef } from 'react';
import type { DiagramDocument } from '@schemawerk/core';
import { allNodeIds } from './selection';
import { independentIds, nudgeOffset, originsOf, shifted } from './group';
import { t } from './messages';
import { isMac } from './platform-keys';
import { selectedIds, type EditorStore } from './store';
import type { EditorApi } from './SchemawerkEditor';
import type { EditorDiagramType } from './types';
import type { FileAction, KeyAction, KeyContext, KeyPress } from './keyboard-actions';
import { resolveKey } from './keyboard-actions';
import { clipboardEntry, fragmentForPaste } from './clipboard';
import { copyElements, duplicateElements, pasteFragment } from './clipboard-actions';
import { insertImage } from './image-insert';
import { runDecor } from './decor-actions';
import { toggleMinimap } from './minimap-actions';
import { runSidePanel } from './panel/panel-focus';

export interface KeyboardShortcutOptions {
  readonly store: EditorStore;
  readonly api: EditorApi;
  /** Ctrl/Cmd+N/O/S i editoren; slås fra når værten har native menu-genveje. */
  readonly fileShortcuts: boolean;
  readonly supportsImages: boolean;
  readonly openPreferences: () => void;
  readonly openContextMenuFromKeyboard: () => void;
  readonly openIconPicker: () => void;
}

/** Felt- og dialogtaster hører til dem selv; genveje og indsæt gælder ikke der. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.closest('[role="dialog"]') !== null
  );
}

/** Flytter en flervalgsmarkering med piletasterne (eller dens taster) som ét undo-trin. */
function nudgeSelection(store: EditorStore, binding: EditorDiagramType['keyboard'][number]) {
  const state = store.getState();
  const ids = selectedIds(state);
  const nodeIds = independentIds(
    state.type,
    state.doc,
    ids.filter((id) => state.doc.nodes.some((n) => n.id === id)),
  );
  const probe = nodeIds[0];
  const relayout = (d: DiagramDocument) =>
    state.type.layout(d, { measureText: state.measure, scope: state.scope });
  const offset = probe ? nudgeOffset(binding, state.context(), probe, relayout) : null;
  if (offset) {
    const moves = shifted(originsOf(state.layout, nodeIds), offset.x, offset.y);
    state.moveElements(moves, t('command.move'));
  }
}

function keyContext({ store, api, fileShortcuts }: KeyboardShortcutOptions): KeyContext {
  const state = store.getState();
  return {
    isMac,
    welcome: state.welcome,
    editing: state.editing !== null,
    fileShortcuts,
    multiEnabled: state.type.multiSelect ?? Boolean(state.type.moveNode),
    canCopy: Boolean(state.type.copy),
    canPaste: Boolean(state.type.paste),
    hasClipboard: clipboardEntry() !== null,
    selection: state.selection,
    selectedCount: selectedIds(state).length,
    multiCount: state.multi.length,
    editOnType: state.type.editOnType !== false,
    keyboard: state.type.keyboard,
    decor: state.type.decor === true,
    canPrint: Boolean(api.openPrint && state.type.renderSvg),
    hasPanel: Boolean(state.type.sidePanel),
  };
}

function fileAction(api: EditorApi, action: FileAction): Promise<boolean> {
  if (action === 'open') return api.open();
  if (action === 'save') return api.save();
  if (action === 'saveAs') return api.saveAs();
  return api.newDocument();
}

/** Udfører en handling; returnerer true når browserens standardvirkning skal stoppes. */
function execute(
  action: KeyAction,
  opts: KeyboardShortcutOptions,
  schedulePaste: () => void,
): boolean {
  return executeSelection(action, opts, schedulePaste) ?? executeCommand(action, opts) ?? false;
}

/** Handlinger der ændrer markering, udklip, elementer eller tekst. Null for de andre. */
function executeSelection(
  action: KeyAction,
  opts: KeyboardShortcutOptions,
  schedulePaste: () => void,
): boolean | null {
  const { store } = opts;
  const state = store.getState();
  switch (action.kind) {
    case 'selectAll':
      state.selectMany(allNodeIds(state));
      return true;
    case 'copy':
      return copyElements(store, selectedIds(state), action.cut);
    case 'duplicate':
      return duplicateElements(store, selectedIds(state));
    case 'pasteFromClipboard':
      schedulePaste();
      return false;
    case 'clearSelection':
      state.select(null);
      return true;
    case 'groupDelete':
      state.deleteElements(selectedIds(state), t('command.delete'));
      return true;
    case 'groupBinding':
      nudgeSelection(store, action.binding);
      return true;
    case 'binding':
      state.dispatch(action.binding.run(state.context()));
      return true;
    case 'startEdit':
      state.startEdit(action.nodeId, action.text);
      return true;
    default:
      return null;
  }
}

/** Handlinger der kører en kommando, åbner en dialog eller menu, eller ikke gør noget. Null for de andre. */
function executeCommand(action: KeyAction, opts: KeyboardShortcutOptions): boolean | null {
  const state = opts.store.getState();
  switch (action.kind) {
    case 'none':
      return false;
    case 'preferences':
      opts.openPreferences();
      return true;
    case 'file':
      void fileAction(opts.api, action.action);
      return true;
    case 'undo':
      state.undo();
      return true;
    case 'redo':
      state.redo();
      return true;
    case 'contextMenu':
      opts.openContextMenuFromKeyboard();
      return true;
    case 'decor':
      runDecor(opts.store, action.op);
      return true;
    case 'iconPicker':
      opts.openIconPicker();
      return true;
    case 'minimap':
      toggleMinimap(opts.store);
      return true;
    case 'sidePanel':
      runSidePanel(action.focusOnly);
      return true;
    case 'print':
      opts.api.openPrint?.('print');
      return true;
    default:
      return null;
  }
}

/** Tastetrykket som resolveKey læser det (også fra en knap, så Enter og mellemrum kan passe til knappen). */
function pressOf(e: KeyboardEvent): KeyPress {
  return {
    key: e.key,
    shift: e.shiftKey,
    alt: e.altKey,
    ctrl: e.ctrlKey,
    meta: e.metaKey,
    onButton: e.target instanceof HTMLButtonElement,
    code: e.code,
  };
}

/** Globale tastegenveje og indsæt (tekst, diagramudsnit og billeder) for editoren. */
export function useKeyboardShortcuts(opts: KeyboardShortcutOptions): void {
  const { store, supportsImages } = opts;
  const pendingPaste = useRef<ReturnType<typeof setTimeout> | null>(null);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  useEffect(() => {
    const schedulePaste = () => {
      // Systemets indsæt-hændelse kommer normalt lige efter; ellers bruges editorens egen kopi.
      if (pendingPaste.current) clearTimeout(pendingPaste.current);
      pendingPaste.current = setTimeout(() => {
        pendingPaste.current = null;
        const entry = clipboardEntry();
        if (entry) pasteFragment(store, entry.fragment);
      }, 80);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isEditableTarget(e.target)) return;
      const current = optsRef.current;
      const action = resolveKey(pressOf(e), keyContext(current));
      if (execute(action, current, schedulePaste)) e.preventDefault();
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
      const fragment = fragmentForPaste(text);
      if (fragment && state.type.paste) {
        e.preventDefault();
        pasteFragment(store, fragment);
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
  }, [store, supportsImages]);
}
