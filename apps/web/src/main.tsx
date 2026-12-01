// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { StrictMode, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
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
  loadEditorFonts,
  type EditorApi,
  type EditorStatus,
} from '@schemawerk/editor';
import { createAutosaver, loadAutosave } from './autosave';
import { createWebPlatform } from './web-platform';

declare global {
  interface Window {
    /** Editorens API; bruges af end-to-end-tests og til fejlsøgning i konsollen. */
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

const platform = createWebPlatform();
const restored = loadAutosave(registry);
const autosaver = createAutosaver();
// Gem altid det ventende, når fanen lukkes, genindlæses eller skjules (mobil lukker ofte uden pagehide).
window.addEventListener('pagehide', () => autosaver.flush());
window.addEventListener('beforeunload', () => autosaver.flush());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') autosaver.flush();
});
/** Der har været et åbent dokument i denne session (så velkomstskærmen betyder "lukket"). */
let hadDocument = false;

function App() {
  const onStatusChange = useCallback((status: EditorStatus) => {
    if (status.welcome) {
      // Velkomstskærmen har intet dokument at gemme. Ved opstart bevares et tidligere
      // autosave; er dokumentet lukket via Startside, glemmes det.
      document.title = 'Schemawerk';
      if (hadDocument) autosaver.clear();
      return;
    }
    hadDocument = true;
    document.title = `${status.dirty ? '• ' : ''}${status.title} – Schemawerk`;
    autosaver.schedule(status.doc, status.fileName, status.dirty);
  }, []);
  const onReady = useCallback((api: EditorApi) => {
    window.schemawerk = api;
  }, []);
  return (
    <SchemawerkEditor
      registry={registry}
      examples={examples}
      codeImport={() => import('./code-import').then((m) => m.loadCodeImportService())}
      codeExport={() => import('./code-export').then((m) => m.loadCodeExportService())}
      platform={platform}
      about={ABOUT}
      {...(restored
        ? {
            initialDocument: restored.doc,
            initialFileName: restored.fileName,
            initialDirty: restored.dirty,
          }
        : {})}
      onStatusChange={onStatusChange}
      onReady={onReady}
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
