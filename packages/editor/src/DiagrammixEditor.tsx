import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './styles.css';
import {
  canRedo,
  canUndo,
  matchesKey,
  type DiagramDocument,
  type ColorChoice,
  type DiagramAction,
  type KeyInput,
  type TextImport,
} from '@diagrammix/core';
import { Canvas, type CanvasHandle } from './Canvas';
import { EditorStoreContext, useEditor } from './context';
import {
  displayName,
  exportDocument,
  importText,
  newDocument,
  openDocument,
  saveDocument,
  type ExportKind,
} from './file-actions';
import { ImportDialog } from './ImportDialog';
import { createCanvasMeasurer } from './measure';
import { Dropdown, Menu, type MenuItem } from './Menu';
import type { PlatformServices } from './platform';
import { createEditorStore, isDirty, type EditorStore } from './store';
import type { EditorRegistry } from './types';

/** Handlinger værten (fx desktop-appens native menu) kan udløse. */
export interface EditorApi {
  newDocument(typeId?: string): Promise<boolean>;
  open(): Promise<boolean>;
  save(): Promise<boolean>;
  saveAs(): Promise<boolean>;
  exportAs(kind: ExportKind): Promise<boolean>;
  openImport(importerId?: string): void;
  undo(): void;
  redo(): void;
  fitToScreen(): void;
  readonly store: EditorStore;
}

export interface EditorStatus {
  readonly title: string;
  readonly fileName: string | null;
  readonly dirty: boolean;
  readonly doc: DiagramDocument;
}

export interface DiagrammixEditorProps {
  readonly registry: EditorRegistry;
  readonly platform: PlatformServices;
  readonly initialDocument?: DiagramDocument;
  readonly initialFileName?: string | null;
  readonly initialDirty?: boolean;
  /** Håndtér Ctrl/Cmd+N/O/S i editoren. Slås fra når værten har native menu-genveje. */
  readonly fileShortcuts?: boolean;
  onReady?(api: EditorApi): void;
  onStatusChange?(status: EditorStatus): void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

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

export function DiagrammixEditor(props: DiagrammixEditorProps) {
  const { registry, initialDocument, initialFileName, initialDirty } = props;
  const [store] = useState(() =>
    createEditorStore({
      registry,
      measure: createCanvasMeasurer(),
      ...(initialDocument ? { initialDocument } : {}),
      ...(initialFileName !== undefined ? { initialFileName } : {}),
      ...(initialDirty !== undefined ? { initialDirty } : {}),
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
  fileShortcuts = true,
  onReady,
  onStatusChange,
  store,
}: DiagrammixEditorProps & { store: EditorStore }) {
  const canvas = useRef<CanvasHandle>(null);
  const [importer, setImporter] = useState<TextImport | null>(null);
  const doc = useEditor((s) => s.doc);
  const savedDoc = useEditor((s) => s.savedDoc);
  const fileName = useEditor((s) => s.fileName);
  const type = useEditor((s) => s.type);
  const registry = useEditor((s) => s.registry);
  const history = useEditor((s) => s.history);
  const selection = useEditor((s) => s.selection);
  const layout = useEditor((s) => s.layout);
  const notices = useEditor((s) => s.notices);
  const dirty = useMemo(() => isDirty({ doc, savedDoc }), [doc, savedDoc]);
  const title = displayName(fileName, doc);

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
      openImport: (importerId) => {
        const found = allImporters.find((i) => i.id === importerId) ?? allImporters[0];
        if (found) setImporter(found);
      },
      undo: () => store.getState().undo(),
      redo: () => store.getState().redo(),
      fitToScreen: () => canvas.current?.fit(),
      store,
    }),
    [after, allImporters, platform, store],
  );

  useEffect(() => {
    onReady?.(api);
  }, [api, onReady]);

  useEffect(() => {
    onStatusChange?.({ title, fileName, dirty, doc });
  }, [title, fileName, dirty, doc, onStatusChange]);

  // Tastatur: globale genveje først, derefter diagramtypens taster, til sidst "skriv for at redigere".
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isEditableTarget(e.target)) return;
      const state = store.getState();
      if (state.editing) return;
      const mod = isMac ? e.metaKey : e.ctrlKey;
      const key = e.key.toLowerCase();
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
      const text = e.clipboardData?.getData('text/plain');
      if (!text || state.editing || !state.type.pasteText) return;
      e.preventDefault();
      state.dispatch(state.type.pasteText(state.context(), text));
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [api, fileShortcuts, store]);

  const connectionKind = useEditor((s) => s.connectionKind);
  const ctx = { doc, layout, selection };
  const selectedKind = type.selectedConnectionKind?.(ctx) ?? null;
  const shownKind = selectedKind ?? connectionKind;
  const kindLabel = type.connectionKinds?.find((k) => k.id === shownKind)?.label ?? '';
  const currentColor = type.currentColor?.(ctx) ?? null;
  const colorEnabled = Boolean(
    type.setColor && type.colorChoices?.some((c) => type.setColor?.(ctx, c.id) != null),
  );

  const newItems: MenuItem[] = registry.types.map((t) => ({
    id: t.id,
    label: t.displayName,
    onSelect: () => void api.newDocument(t.id),
  }));
  const exportItems: MenuItem[] = [
    ...(type.renderSvg
      ? [
          {
            id: 'svg',
            label: 'SVG-billede',
            hint: '.svg',
            onSelect: () => void api.exportAs('svg'),
          },
          {
            id: 'png',
            label: 'PNG-billede',
            hint: '.png',
            onSelect: () => void api.exportAs('png'),
          },
        ]
      : []),
    ...(type.textExports ?? []).map((x) => ({
      id: `text:${x.id}`,
      label: x.label,
      hint: `.${x.extension}`,
      onSelect: () => void api.exportAs(`text:${x.id}`),
    })),
  ];

  return (
    <div className="dmx-app">
      <header className="dmx-toolbar" role="toolbar" aria-label="Værktøjslinje">
        <div className="dmx-brand" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" className="dmx-logo">
            <circle cx="12" cy="12" r="3.2" />
            <path d="M14.8 10.6 C17 8, 18 6.5, 20.5 6.5 M14.8 13.4 C17 16, 18 17.5, 20.5 17.5 M9.2 12 C7 12, 5.5 9, 3.5 9" />
          </svg>
          <span>Diagrammix</span>
        </div>
        <div className="dmx-group">
          {newItems.length > 1 ? (
            <Menu label="Ny" items={newItems} onClose={refocus} />
          ) : (
            <ToolButton
              label="Ny"
              title={`Nyt dokument (${MOD}N)`}
              onClick={() => void api.newDocument()}
            />
          )}
          <ToolButton label="Åbn" title={`Åbn (${MOD}O)`} onClick={() => void api.open()} />
          <ToolButton label="Gem" title={`Gem (${MOD}S)`} onClick={() => void api.save()} />
          <ToolButton
            label="Gem som"
            title={`Gem som (${MOD}Shift+S)`}
            onClick={() => void api.saveAs()}
          />
          <Menu label="Eksportér" items={exportItems} onClose={refocus} />
          {allImporters.length > 1 ? (
            <Menu
              label="Importér"
              items={allImporters.map((imp) => ({
                id: imp.id,
                label: imp.label,
                hint: `.${imp.extensions[0] ?? 'txt'}`,
                onSelect: () => api.openImport(imp.id),
              }))}
            />
          ) : allImporters.length === 1 ? (
            <ToolButton
              label="Importér"
              title={`Importér fra ${allImporters[0]?.label ?? ''}`}
              onClick={() => api.openImport()}
            />
          ) : null}
        </div>
        <div className="dmx-group">
          <ToolButton
            label="Fortryd"
            title={`Fortryd (${MOD}Z)`}
            disabled={!canUndo(history)}
            onClick={() => {
              api.undo();
              refocus();
            }}
          />
          <ToolButton
            label="Gentag"
            title={`Gentag (${MOD}Y)`}
            disabled={!canRedo(history)}
            onClick={() => {
              api.redo();
              refocus();
            }}
          />
        </div>
        <div className="dmx-group">
          {groupActions(type.actions ?? []).map((entry) =>
            'group' in entry ? (
              <Menu
                key={entry.group}
                label={entry.group}
                items={entry.actions.map((action) => ({
                  id: action.id,
                  label: action.label,
                  ...(action.shortcut ? { hint: action.shortcut } : {}),
                  disabled: !action.isEnabled(ctx),
                  onSelect: () => {
                    const state = store.getState();
                    state.dispatch(action.run(state.context()));
                    if (!store.getState().editing) refocus();
                  },
                }))}
              />
            ) : (
              <ToolButton
                key={entry.action.id}
                label={entry.action.label}
                title={
                  entry.action.shortcut
                    ? `${entry.action.label} (${entry.action.shortcut})`
                    : entry.action.label
                }
                disabled={!entry.action.isEnabled(ctx)}
                onClick={() => {
                  const state = store.getState();
                  state.dispatch(entry.action.run(state.context()));
                  if (!store.getState().editing) refocus();
                }}
              />
            ),
          )}
        </div>
        {type.connectionKinds && type.connectionKinds.length > 0 && (
          <div className="dmx-group">
            <Dropdown
              label={<span className="dmx-kind-label">Relation: {kindLabel}</span>}
              title={
                selectedKind
                  ? 'Skift typen af den valgte relation'
                  : 'Typen af nye relationer (træk fra en prik på kanten af et element)'
              }
              popup="menu"
              panelRole="menu"
            >
              {(close) =>
                type.connectionKinds?.map((kind) => (
                  <button
                    key={kind.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={kind.id === shownKind}
                    className="dmx-menu-item"
                    onClick={() => {
                      close();
                      const state = store.getState();
                      state.setConnectionKind(kind.id);
                      state.dispatch(
                        state.type.setConnectionKind?.(state.context(), kind.id) ?? null,
                      );
                      refocus();
                    }}
                  >
                    <span>{kind.label}</span>
                    {kind.hint && <span className="dmx-menu-hint">{kind.hint}</span>}
                  </button>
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
                  Farve
                </>
              }
              title="Grenens farve"
              disabled={!colorEnabled}
              popup="true"
              panelRole="group"
              panelLabel="Grenfarve"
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
                        aria-label={`Farve: ${c.label}`}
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
                    title="Brug grenens automatiske farve"
                    onClick={() => {
                      const state = store.getState();
                      state.dispatch(type.setColor?.(state.context(), null) ?? null);
                      close();
                      refocus();
                    }}
                  >
                    Automatisk farve
                  </button>
                </>
              )}
            </Dropdown>
          </div>
        )}
        <div className="dmx-title" title={title}>
          <span data-testid="document-title">{title}</span>
          {dirty && (
            <span className="dmx-dirty" aria-label="Ugemte ændringer" title="Ugemte ændringer" />
          )}
        </div>
      </header>
      <main className="dmx-stage">
        <Canvas ref={canvas} />
        <div className="dmx-view-controls" role="group" aria-label="Visning">
          <button
            type="button"
            className="dmx-button"
            aria-label="Zoom ud"
            title="Zoom ud"
            onClick={() => canvas.current?.zoomOut()}
          >
            −
          </button>
          <button
            type="button"
            className="dmx-button"
            aria-label="Zoom ind"
            title="Zoom ind"
            onClick={() => canvas.current?.zoomIn()}
          >
            +
          </button>
          <button
            type="button"
            className="dmx-button"
            title="Tilpas til skærm"
            onClick={() => {
              canvas.current?.fit();
              refocus();
            }}
          >
            Tilpas
          </button>
        </div>
        <p className="dmx-hints" aria-hidden="true">
          {(type.actions ?? [])
            .filter((a) => a.shortcut)
            .map((a) => `${a.shortcut}: ${a.label.toLowerCase()}`)
            .concat(type.hints ?? [])
            .join('  ·  ')}
        </p>
        <div className="dmx-notices" role="status" aria-live="polite">
          {notices.map((n) => (
            <NoticeView key={n.id} id={n.id} kind={n.kind} message={n.message} />
          ))}
        </div>
      </main>
      {importer && (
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
            return file?.text ?? null;
          }}
          onImport={(text) => {
            setImporter(null);
            void after(importText(store, platform, text, importer.id));
          }}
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

function ToolButton(props: { label: string; title: string; disabled?: boolean; onClick(): void }) {
  return (
    <button
      type="button"
      className="dmx-button"
      title={props.title}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.label}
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
