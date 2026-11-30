// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { StrictMode, useCallback, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask } from '@tauri-apps/plugin-dialog';
import { createExampleRegistry, createRegistry } from '@schemawerk/core';
import { erExamples } from '@schemawerk/diagram-er';
import { mindMapExamples } from '@schemawerk/diagram-mindmap';
import { activityExamples } from '@schemawerk/diagram-uml-activity';
import { classExamples } from '@schemawerk/diagram-uml-class';
import { sequenceExamples } from '@schemawerk/diagram-uml-sequence';
import { stateExamples } from '@schemawerk/diagram-uml-state';
import { useCaseExamples } from '@schemawerk/diagram-uml-usecase';
import { erDiagramType } from '@schemawerk/diagram-er/react';
import { mindMapDiagramType } from '@schemawerk/diagram-mindmap/react';
import { umlActivityDiagramType } from '@schemawerk/diagram-uml-activity/react';
import { umlClassDiagramType } from '@schemawerk/diagram-uml-class/react';
import { umlSequenceDiagramType } from '@schemawerk/diagram-uml-sequence/react';
import { umlStateDiagramType } from '@schemawerk/diagram-uml-state/react';
import { umlUseCaseDiagramType } from '@schemawerk/diagram-uml-usecase/react';
import {
  SchemawerkEditor,
  activeLanguage,
  applyTheme,
  getPreferences,
  isMac,
  loadEditorFonts,
  type EditorApi,
  type EditorStatus,
} from '@schemawerk/editor';
import { createTauriPlatform } from './tauri-platform';
import { t } from './messages';

declare global {
  interface Window {
    /** Editorens API; bruges af desktop-testene (WebDriver) og til fejlsøgning. */
    schemawerk?: EditorApi;
  }
}

const ABOUT = { version: __APP_VERSION__ };

const registry = createRegistry([
  mindMapDiagramType,
  umlClassDiagramType,
  umlUseCaseDiagramType,
  umlStateDiagramType,
  umlActivityDiagramType,
  umlSequenceDiagramType,
  erDiagramType,
]);
/** De indbyggede eksempler; hver diagramtype leverer sine egne. */
const examples = createExampleRegistry([
  ...mindMapExamples,
  ...classExamples,
  ...useCaseExamples,
  ...stateExamples,
  ...activityExamples,
  ...sequenceExamples,
  ...erExamples,
]);

const platform = createTauriPlatform();
/**
 * Kun macOS har en native menulinje (øverst på skærmen). På Linux og Windows
 * bruges appens egen værktøjslinje, og editoren håndterer fil-genvejene.
 */
const nativeMenu = isMac;

/** Kommandoer fra den native menu (se src-tauri/src/main.rs). */
const MENU_EVENT = 'schemawerk://menu';

function runMenuCommand(api: EditorApi, id: string): void {
  // Ny/importér er generiske: menu-id'et bærer diagramtypens eller importørens id.
  if (id.startsWith('new-')) {
    void api.newDocument(id.slice('new-'.length));
    return;
  }
  if (id.startsWith('import-')) {
    api.openImport(id.slice('import-'.length));
    return;
  }
  if (id.startsWith('example-')) {
    void api.openExample(id.slice('example-'.length));
    return;
  }
  switch (id) {
    case 'new':
      void api.newDocument();
      break;
    case 'open':
      void api.open();
      break;
    case 'save':
      void api.save();
      break;
    case 'save-as':
      void api.saveAs();
      break;
    case 'export-svg':
      void api.exportAs('svg');
      break;
    case 'export-png':
      void api.exportAs('png');
      break;
    case 'export-text': {
      // Den aktuelle diagramtypes tekstformat (Markdown for mind map, PlantUML for UML).
      const exporter = api.store.getState().type.textExports?.[0];
      if (exporter) void api.exportAs(`text:${exporter.id}`);
      break;
    }
    case 'export-sql': {
      // ER-diagrammet: SQL i den første dialekt (de øvrige vælges i appens eksportmenu).
      const exporter = api.store.getState().type.textExports?.find((e) => e.id.startsWith('sql-'));
      if (exporter) void api.exportAs(`text:${exporter.id}`);
      break;
    }
    case 'export-mermaid': {
      // Mermaid findes for klasse, tilstand, aktivitet og sekvens.
      const exporter = api.store.getState().type.textExports?.find((e) => e.id === 'mermaid');
      if (exporter) void api.exportAs(`text:${exporter.id}`);
      break;
    }
    case 'undo':
      api.undo();
      break;
    case 'redo':
      api.redo();
      break;
    case 'fit':
      api.fitToScreen();
      break;
    case 'about':
      api.openAbout();
      break;
    case 'preferences':
      api.openPreferences();
      break;
  }
}

function App() {
  const api = useRef<EditorApi | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    if (!isTauri()) return;
    // Den native menu (macOS) skal vise samme sprog som brugerfladen.
    // Eksemplerne sendes med, så menuen Hjælp → Eksempler følger registreringen og sproget.
    const menuExamples = examples.examples.map((e) => [
      e.id,
      e.title(),
      registry.get(e.diagramType)?.displayName ?? e.diagramType,
    ]);
    void invoke('set_menu_language', { language: activeLanguage(), examples: menuExamples }).catch(
      () => undefined,
    );
    const window = getCurrentWindow();
    const unlistenMenu = listen<string>(MENU_EVENT, (event) => {
      if (api.current) runMenuCommand(api.current, event.payload);
    });
    const unlistenClose = window.onCloseRequested(async (event) => {
      if (!dirty.current) return;
      const discard = await ask(t('confirm.close'), {
        title: 'Schemawerk',
        kind: 'warning',
        okLabel: t('confirm.closeOk'),
        cancelLabel: t('confirm.cancel'),
      });
      if (!discard) event.preventDefault();
    });
    return () => {
      void unlistenMenu.then((f) => f());
      void unlistenClose.then((f) => f());
    };
  }, []);

  const onReady = useCallback((editor: EditorApi) => {
    api.current = editor;
    window.schemawerk = editor;
  }, []);

  const onStatusChange = useCallback((status: EditorStatus) => {
    dirty.current = status.dirty;
    const title = status.welcome
      ? 'Schemawerk'
      : `${status.dirty ? '• ' : ''}${status.title} – Schemawerk`;
    document.title = title;
    if (isTauri()) void getCurrentWindow().setTitle(title);
  }, []);

  // Med en native menu (macOS) håndterer den fil-genvejene, ellers gør editoren.
  return (
    <SchemawerkEditor
      registry={registry}
      examples={examples}
      platform={platform}
      about={ABOUT}
      fileShortcuts={!isTauri() || !nativeMenu}
      onReady={onReady}
      onStatusChange={onStatusChange}
    />
  );
}

// Tema og sprog før første tegning, så der ikke blinker et forkert tema.
applyTheme(getPreferences().theme);
document.documentElement.lang = activeLanguage();

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root');
const root = createRoot(container);
// Skriften indlæses først, så tekstmålingen (og dermed layoutet) passer fra start.
void loadEditorFonts().then(() =>
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
