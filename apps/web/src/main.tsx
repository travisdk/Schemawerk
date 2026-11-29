// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { StrictMode, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { createRegistry } from '@diagrammix/core';
import { mindMapDiagramType } from '@diagrammix/diagram-mindmap/react';
import { umlActivityDiagramType } from '@diagrammix/diagram-uml-activity/react';
import { umlClassDiagramType } from '@diagrammix/diagram-uml-class/react';
import { umlSequenceDiagramType } from '@diagrammix/diagram-uml-sequence/react';
import { umlStateDiagramType } from '@diagrammix/diagram-uml-state/react';
import { umlUseCaseDiagramType } from '@diagrammix/diagram-uml-usecase/react';
import {
  DiagrammixEditor,
  loadEditorFonts,
  type EditorApi,
  type EditorStatus,
} from '@diagrammix/editor';
import { createAutosaver, loadAutosave } from './autosave';
import { createWebPlatform } from './web-platform';

declare global {
  interface Window {
    /** Editorens API; bruges af end-to-end-tests og til fejlsøgning i konsollen. */
    diagrammix?: EditorApi;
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
]);
const platform = createWebPlatform();
const restored = loadAutosave(registry);
const autosaver = createAutosaver();
window.addEventListener('pagehide', () => autosaver.flush());
/** Der har været et åbent dokument i denne session (så velkomstskærmen betyder "lukket"). */
let hadDocument = false;

function App() {
  const onStatusChange = useCallback((status: EditorStatus) => {
    if (status.welcome) {
      // Velkomstskærmen har intet dokument at gemme. Ved opstart bevares et tidligere
      // autosave; er dokumentet lukket via Startside, glemmes det.
      document.title = 'Diagrammix';
      if (hadDocument) autosaver.clear();
      return;
    }
    hadDocument = true;
    document.title = `${status.dirty ? '• ' : ''}${status.title} – Diagrammix`;
    autosaver.schedule(status.doc, status.fileName, status.dirty);
  }, []);
  const onReady = useCallback((api: EditorApi) => {
    window.diagrammix = api;
  }, []);
  return (
    <DiagrammixEditor
      registry={registry}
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

const container = document.getElementById('root');
if (!container) throw new Error('Mangler #root');
const root = createRoot(container);
// Skriften indlæses først, så tekstmålingen (og dermed layoutet) passer fra start.
void loadEditorFonts().then(() =>
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
