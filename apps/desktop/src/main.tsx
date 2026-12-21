// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { StrictMode, useCallback, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask } from '@tauri-apps/plugin-dialog';
import { createExampleRegistry, createRegistry } from '@schemawerk/core';
import { architectureExamples } from '@schemawerk/diagram-architecture';
import { c4Examples } from '@schemawerk/diagram-c4';
import { dfdExamples } from '@schemawerk/diagram-dfd';
import { erExamples } from '@schemawerk/diagram-er';
import { flowchartExamples } from '@schemawerk/diagram-flowchart';
import { freeformExamples } from '@schemawerk/diagram-freeform';
import { mindMapExamples } from '@schemawerk/diagram-mindmap';
import { activityExamples } from '@schemawerk/diagram-uml-activity';
import { classExamples } from '@schemawerk/diagram-uml-class';
import { sequenceExamples } from '@schemawerk/diagram-uml-sequence';
import { stateExamples } from '@schemawerk/diagram-uml-state';
import { useCaseExamples } from '@schemawerk/diagram-uml-usecase';
import { architectureDiagramType } from '@schemawerk/diagram-architecture/react';
import { c4DiagramType } from '@schemawerk/diagram-c4/react';
import { dfdDiagramType } from '@schemawerk/diagram-dfd/react';
import { erDiagramType } from '@schemawerk/diagram-er/react';
import { flowchartDiagramType } from '@schemawerk/diagram-flowchart/react';
import { freeformDiagramType } from '@schemawerk/diagram-freeform/react';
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
import { createTauriPrinting } from './tauri-printing';
import { t } from './messages';

/** Det der først indlæses, når det bruges (kode ↔ diagram og PDF). */
const LAZY = {
  codeImport: () => import('./code-import').then((m) => m.loadCodeImportService()),
  codeExport: () => import('./code-export').then((m) => m.loadCodeExportService()),
  pdf: () => import('./pdf').then((m) => m.loadPdfService()),
};

declare global {
  interface Window {
    /** Editorens API; bruges af desktop-testene (WebDriver) og til fejlsøgning. */
    schemawerk?: EditorApi;
  }
}

const ABOUT = { version: __APP_VERSION__ };
/** Diagramtyper der kan have billeder (mind map i denne version). */
const IMAGE_TYPES = ['mindmap', 'freeform'];
/** Diagramtyper med noter (detaljetekst på et emne). */
const NOTE_TYPES = ['mindmap'];

const registry = createRegistry([
  mindMapDiagramType,
  umlClassDiagramType,
  umlUseCaseDiagramType,
  umlStateDiagramType,
  umlActivityDiagramType,
  umlSequenceDiagramType,
  erDiagramType,
  dfdDiagramType,
  architectureDiagramType,
  c4DiagramType,
  flowchartDiagramType,
  freeformDiagramType,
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
  ...dfdExamples,
  ...architectureExamples,
  ...c4Examples,
  ...flowchartExamples,
  ...freeformExamples,
]);

const platform = { ...createTauriPlatform(), ...createTauriPrinting() };
/**
 * Kun macOS har en native menulinje (øverst på skærmen). På Linux og Windows
 * bruges appens egen værktøjslinje, og editoren håndterer fil-genvejene.
 */
const nativeMenu = isMac;

/** Kommandoer fra den native menu (se src-tauri/src/main.rs). */
const MENU_EVENT = 'schemawerk://menu';

/** Eksportér med typens første tekstformat, der opfylder betingelsen (hvis den har et). */
function exportText(api: EditorApi, match: (id: string) => boolean): void {
  const exporter = api.store.getState().type.textExports?.find((e) => match(e.id));
  if (exporter) void api.exportAs(`text:${exporter.id}`);
}

/** Menukommandoer med fast id. */
const COMMANDS: Record<string, (api: EditorApi) => void> = {
  new: (api) => void api.newDocument(),
  open: (api) => void api.open(),
  save: (api) => void api.save(),
  'save-as': (api) => void api.saveAs(),
  'insert-image': (api) => api.insertImage(),
  'export-svg': (api) => void api.exportAs('svg'),
  'export-png': (api) => void api.exportAs('png'),
  'export-pdf': (api) => api.openPrint?.('pdf'),
  print: (api) => api.openPrint?.('print'),
  // Den aktuelle types første tekstformat (Markdown for mind map, PlantUML/Mermaid for UML).
  'export-text': (api) => exportText(api, () => true),
  // ER-diagrammet: SQL i den første dialekt (de øvrige vælges i appens eksportmenu).
  'export-sql': (api) => exportText(api, (id) => id.startsWith('sql-')),
  'export-mermaid': (api) => exportText(api, (id) => id === 'mermaid'),
  undo: (api) => api.undo(),
  redo: (api) => api.redo(),
  fit: (api) => api.fitToScreen(),
  about: (api) => api.openAbout(),
  preferences: (api) => api.openPreferences(),
};

/** Generiske kommandoer: menu-id'et bærer diagramtypens, importørens eller eksemplets id. */
const PREFIXED: readonly [string, (api: EditorApi, id: string) => void][] = [
  ['new-', (api, id) => void api.newDocument(id)],
  ['import-', (api, id) => api.openImport(id)],
  ['export-', (api, id) => void api.exportAs(`text:${id}`)],
  ['example-', (api, id) => void api.openExample(id)],
];

function runMenuCommand(api: EditorApi, id: string): void {
  // Faste id'er først (fx export-svg); ellers præfiks (fx import-<format>).
  const command = COMMANDS[id];
  if (command) return command(api);
  const prefixed = PREFIXED.find(([prefix]) => id.startsWith(prefix));
  if (prefixed) prefixed[1](api, id.slice(prefixed[0].length));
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
      imageDiagramTypes={IMAGE_TYPES}
      noteDiagramTypes={NOTE_TYPES}
      {...LAZY}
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
