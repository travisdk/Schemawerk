// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useRef } from 'react';
import { setNodeData } from '@schemawerk/core';
import { AboutDialog, type AboutInfo } from './AboutDialog';
import { BinaryImportDialog } from './BinaryImportDialog';
import { CodeExportDialog } from './CodeExportDialog';
import { CodeImportDialog } from './CodeImportDialog';
import { importBytes, importText } from './file-actions';
import type { FileRef, PlatformServices } from './platform';
import { ImportDialog } from './ImportDialog';
import { loadCodeImport } from './code-import-actions';
import { NoteDialog } from './NoteDialog';
import { PreferencesDialog } from './PreferencesDialog';
import {
  getLanguagePreference,
  setLanguagePreference,
  setPreferences,
  type Preferences,
} from './preferences';
import { t } from './messages';
import { isDirty, type EditorStore } from './store';
import type { DialogSetters, DialogState } from './useDialogs';

export interface EditorDialogsProps {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly about: AboutInfo;
  readonly state: DialogState;
  readonly set: DialogSetters;
  readonly refocus: () => void;
  readonly after: <T>(promise: Promise<T>) => Promise<T>;
}

/** De åbne dialoger (import, kode, eksport, note, om og indstillinger). Kun den åbne vises. */
export function EditorDialogs(props: EditorDialogsProps) {
  const { store, platform, state, set, refocus, after } = props;
  // Filen importteksten kom fra (så billeder ved siden af den kan findes).
  const importBase = useRef<FileRef | null>(null);
  const { importer, binaryImporter, codeService, exportService, noteFor, aboutOpen, prefsOpen } =
    state;

  const savePreferences = (next: Preferences, language: string) => {
    setPreferences(next);
    set.setPrefsOpen(false);
    if (language !== getLanguagePreference()) {
      setLanguagePreference(language);
      // Tekster som diagramtypernes navne beregnes ved opstart, så sproget skifter ved
      // genindlæsning. Med ugemte ændringer venter det til næste start.
      const current = store.getState();
      if (current.welcome || !isDirty(current)) {
        window.location.reload();
        return;
      }
      current.notify('info', t('notice.languageOnRestart'));
    }
    refocus();
  };

  return (
    <>
      {importer && (
        <ImportDialog
          importer={importer}
          onClose={() => {
            set.setImporter(null);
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
            set.setImporter(null);
            const base = importBase.current;
            importBase.current = null;
            void after(importText(store, platform, text, importer.id, base));
          }}
        />
      )}
      {codeService && (
        <CodeImportDialog
          service={codeService}
          platform={platform}
          onImport={(result) => loadCodeImport(store, platform, result)}
          onClose={() => {
            set.setCodeService(null);
            refocus();
          }}
        />
      )}
      {exportService && (
        <CodeExportDialog
          service={exportService}
          diagramType={store.getState().type.id}
          doc={store.getState().doc}
          platform={platform}
          onClose={() => {
            set.setExportService(null);
            refocus();
          }}
        />
      )}
      {binaryImporter && (
        <BinaryImportDialog
          importer={binaryImporter}
          platform={platform}
          onClose={() => {
            set.setBinaryImporter(null);
            refocus();
          }}
          onImport={(file, sheet) => {
            set.setBinaryImporter(null);
            void after(importBytes(store, platform, file.bytes, binaryImporter, sheet));
          }}
        />
      )}
      {noteFor !== null && (
        <NoteDialog
          initial={String(
            store.getState().doc.nodes.find((n) => n.id === noteFor)?.data.note ?? '',
          )}
          onSave={(text) => {
            const trimmed = text.trim() === '' ? undefined : text;
            store.getState().dispatch({
              command: setNodeData(noteFor, 'note', trimmed, t('note.command')),
            });
            set.setNoteFor(null);
            refocus();
          }}
          onClose={() => {
            set.setNoteFor(null);
            refocus();
          }}
        />
      )}
      {aboutOpen && (
        <AboutDialog
          info={props.about}
          onClose={() => {
            set.setAboutOpen(false);
            refocus();
          }}
        />
      )}
      {prefsOpen && (
        <PreferencesDialog
          onSave={savePreferences}
          onClose={() => {
            set.setPrefsOpen(false);
            refocus();
          }}
        />
      )}
    </>
  );
}
