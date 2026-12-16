// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, type RefObject } from 'react';
import type {
  CodeExportService,
  CodeImportService,
  ExampleRegistry,
  PdfProvider,
  TextImport,
} from '@schemawerk/core';
import type { CanvasHandle } from './Canvas';
import type { DialogSetters } from './useDialogs';
import type { EditorApi } from './editor-types';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';
import { goHome, newDocument, openDocument, openExample, saveDocument } from './file-actions';
import { exportDocument, type ExportKind } from './export-actions';
import { printApi } from './open-print';
import { codeApi } from './open-code';
import { importFromFile } from './file-import-actions';

export interface EditorApiDeps {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly examples: ExampleRegistry | undefined;
  readonly codeImport: (() => Promise<CodeImportService>) | undefined;
  readonly codeExport: (() => Promise<CodeExportService>) | undefined;
  readonly pdf: PdfProvider | undefined;
  /** Efter en filhandling: fokus til lærredet, medmindre en dialog er åben. */
  readonly after: <T>(promise: Promise<T>) => Promise<T>;
  readonly allImporters: readonly TextImport[];
  readonly dialogs: DialogSetters;
  readonly imageAction: { readonly current: () => void };
  readonly canvas: RefObject<CanvasHandle | null>;
}

/** Eksport fra menuen; diagrammer i niveauer spørger først, hvilke niveauer der skal med. */
function exportAction(
  store: EditorStore,
  platform: PlatformServices,
  after: EditorApiDeps['after'],
  dialogs: DialogSetters,
  kind: ExportKind,
): Promise<boolean> {
  if ((kind === 'svg' || kind === 'png') && store.getState().type.levels) {
    dialogs.setExportKind(kind);
    return Promise.resolve(false);
  }
  return after(exportDocument(store, platform, kind));
}

/** Handlingerne værten kan udløse (EditorApi). Stabil, så onReady kun kaldes når det skal. */
export function useEditorApi(deps: EditorApiDeps): EditorApi {
  const {
    store,
    platform,
    examples,
    codeImport,
    codeExport,
    after,
    allImporters,
    dialogs,
    imageAction,
    canvas,
    pdf,
  } = deps;
  return useMemo<EditorApi>(
    () => ({
      newDocument: (typeId) =>
        after(newDocument(store, platform, typeId ?? store.getState().type.id)),
      open: () => after(openDocument(store, platform)),
      save: () => after(saveDocument(store, platform, false)),
      saveAs: () => after(saveDocument(store, platform, true)),
      exportAs: (kind) => exportAction(store, platform, after, dialogs, kind),
      ...printApi(store, pdf, dialogs),
      insertImage: () => imageAction.current(),
      openImport: (importerId) => {
        const found = allImporters.find((i) => i.id === importerId) ?? allImporters[0];
        if (!found) return;
        if (found.binary) dialogs.setBinaryImporter(found);
        else dialogs.setImporter(found);
      },
      importFile: () => after(importFromFile(store, platform, dialogs)),
      ...codeApi(codeImport, codeExport, dialogs, platform),
      undo: () => store.getState().undo(),
      redo: () => store.getState().redo(),
      fitToScreen: () => canvas.current?.fit(),
      openAbout: () => dialogs.setAboutOpen(true),
      openPreferences: () => dialogs.setPrefsOpen(true),
      goHome: () => goHome(store, platform),
      openExample: async (id) => {
        const example = examples?.get(id);
        return example ? after(openExample(store, platform, example)) : false;
      },
      store,
    }),
    [
      after,
      allImporters,
      canvas,
      codeExport,
      codeImport,
      dialogs,
      examples,
      imageAction,
      pdf,
      platform,
      store,
    ],
  );
}
