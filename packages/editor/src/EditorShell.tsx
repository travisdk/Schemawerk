// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { isDirty, type EditorStore } from './store';
import type { CanvasHandle } from './Canvas';
import { ContextMenu } from './ContextMenu';
import { EditorDialogs } from './EditorDialogs';
import { EditorStage } from './EditorStage';
import type { SchemawerkEditorProps } from './editor-types';
import { useContextMenu } from './useContextMenu';
import { useDialogs } from './useDialogs';
import { useEditorApi } from './useEditorApi';
import { useImageActions } from './useImageActions';
import { useKeyboardShortcuts } from './useKeyboardShortcuts';
import { useEditor } from './context';
import { useExternalChanges } from './external-changes';
import { releaseUnusedAssetUrls } from './assets-view';
import { displayName } from './file-actions';
import { applyTheme, usePreferences } from './preferences';
import { MOD } from './platform-keys';
import { t } from './messages';
import { Notices } from './Notices';
import { Toolbar } from './Toolbar';
import { Welcome } from './Welcome';
import { exampleMenuItems } from './toolbar-items';

/**
 * Editorens skal: sætter hooks og dialoger sammen. Ingen funktionalitet bor her; ny funktion
 * placeres i en hook eller komponent (se CLAUDE.md).
 */
export function EditorShell({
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
  const preferences = usePreferences();
  useLayoutEffect(() => applyTheme(preferences.theme), [preferences.theme]);
  const doc = useEditor((s) => s.doc);
  const savedDoc = useEditor((s) => s.savedDoc);
  const fileName = useEditor((s) => s.fileName);
  const type = useEditor((s) => s.type);
  const registry = useEditor((s) => s.registry);
  const welcome = useEditor((s) => s.welcome);
  const dirty = useMemo(() => isDirty({ doc, savedDoc }), [doc, savedDoc]);
  const supportsImages = Boolean(imageDiagramTypes?.includes(type.id));
  const supportsNotes = Boolean(noteDiagramTypes?.includes(type.id));
  const { state: dialogs, set: setDialogs } = useDialogs();
  const title = welcome ? t('title.welcome') : displayName(fileName, doc);

  // Billeder der er fjernet fra dokumentet frigives (object URL'er).
  useEffect(() => releaseUnusedAssetUrls(doc), [doc]);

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
  const { chooseImage, imageAction, onDragOver, onDrop } = useImageActions(
    store,
    platform,
    refocus,
    supportsImages,
  );
  const api = useEditorApi({
    store,
    platform,
    examples,
    codeImport,
    codeExport,
    after,
    allImporters,
    dialogs: setDialogs,
    imageAction: imageAction,
    canvas,
  });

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

  const chooseImageFor = useCallback(
    (id: string) => {
      store.getState().select(id);
      void chooseImage();
    },
    [chooseImage, store],
  );
  const menu = useContextMenu({
    store,
    canvas,
    supportsImages,
    supportsNotes,
    chooseImageFor,
    editNote: setDialogs.setNoteFor,
    refocus,
  });
  useKeyboardShortcuts({
    store,
    api,
    fileShortcuts,
    supportsImages,
    openPreferences: () => setDialogs.setPrefsOpen(true),
    openContextMenuFromKeyboard: menu.openContextMenuFromKeyboard,
  });

  const dialogNodes = (
    <EditorDialogs
      store={store}
      platform={platform}
      about={about}
      state={dialogs}
      set={setDialogs}
      refocus={refocus}
      after={after}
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
        <Notices />
        {dialogNodes}
      </div>
    );
  }

  return (
    <div className="dmx-app" onDragOver={onDragOver} onDrop={onDrop}>
      <Toolbar
        api={api}
        registry={registry}
        importers={allImporters}
        codeExport={Boolean(codeExport)}
        codeImport={Boolean(codeImport && platform.openSourceFiles)}
        supportsImages={supportsImages}
        title={title}
        dirty={dirty}
        exampleItems={exampleMenuItems(registry, examples, (id) => void api.openExample(id))}
        refocus={refocus}
        chooseImage={() => void chooseImage()}
      />
      <EditorStage canvas={canvas} onContextMenu={menu.openContextMenu} refocus={refocus} />
      {dialogNodes}
      {menu.contextMenu && (
        <ContextMenu
          x={menu.contextMenu.x}
          y={menu.contextMenu.y}
          label={menu.contextMenu.label}
          items={menu.contextMenu.items}
          onClose={menu.closeContextMenu}
        />
      )}
    </div>
  );
}
