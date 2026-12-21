// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Fragment, StrictMode, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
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
  loadEditorFonts,
  type EditorApi,
  type EditorStatus,
} from '@schemawerk/editor';
import { createAutosaver, indexedDbBackend, loadAutosave, type Restored } from './autosave';
import { t } from './messages';
import { codeExamples } from './code-shop';
import { DemoFrame } from './DemoFrame';
import { createWebPlatform } from './web-platform';
import { createWebPrinting } from './web-printing';

/** Det der først indlæses, når det bruges (kode ↔ diagram og PDF). */
const LAZY = {
  codeImport: () => import('./code-import').then((m) => m.loadCodeImportService()),
  codeExport: () => import('./code-export').then((m) => m.loadCodeExportService()),
  pdf: () => import('./pdf').then((m) => m.loadPdfService()),
};

declare global {
  interface Window {
    /** Editorens API; bruges af end-to-end-tests og til fejlsøgning i konsollen. */
    schemawerk?: EditorApi;
  }
}

/** Stien bygges ind, så licensfilen også findes, når demoen ligger under /app/. */
const ABOUT = {
  version: __APP_VERSION__,
  licensesUrl: `${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.txt`,
};
const Frame = import.meta.env.MODE === 'demo' ? DemoFrame : Fragment;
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
  ...codeExamples,
  ...erExamples,
  ...dfdExamples,
  ...architectureExamples,
  ...c4Examples,
  ...flowchartExamples,
  ...freeformExamples,
]);

const platform = { ...createWebPlatform(), ...createWebPrinting() };
// Autosave ligger i IndexedDB; det gemte dokument hentes før editoren vises (se nedenfor).
const autosaver = createAutosaver(indexedDbBackend(), {
  onError: (reason) => {
    // Et fuldt lager er ikke en fejl i dokumentet: det er åbent, og brugeren får at vide at gemme det.
    window.schemawerk?.store
      .getState()
      .notify('error', t(reason === 'quota' ? 'autosave.quota' : 'autosave.failed'));
  },
});
let restored: Restored | null = null;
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
      imageDiagramTypes={IMAGE_TYPES}
      noteDiagramTypes={NOTE_TYPES}
      {...LAZY}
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
void Promise.all([
  loadEditorFonts(),
  loadAutosave(registry, indexedDbBackend(), localStorage).then((value) => {
    restored = value;
  }),
]).then(() =>
  root.render(
    <StrictMode>
      <Frame>
        <App />
      </Frame>
    </StrictMode>,
  ),
);
