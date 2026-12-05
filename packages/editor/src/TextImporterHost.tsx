// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useRef } from 'react';
import type { TextImport } from '@schemawerk/core';
import { importText } from './file-actions';
import { ImportDialog } from './ImportDialog';
import type { FileRef, PlatformServices } from './platform';
import type { EditorStore } from './store';
import type { DialogSetters } from './useDialogs';

/** Dialogen for en tekstimportør: indsæt tekst eller vælg en fil. */
export function TextImporterHost({
  store,
  platform,
  importer,
  set,
  refocus,
  after,
}: {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly importer: TextImport;
  readonly set: DialogSetters;
  readonly refocus: () => void;
  readonly after: <T>(promise: Promise<T>) => Promise<T>;
}) {
  // Filen importteksten kom fra (så billeder ved siden af den kan findes).
  const importBase = useRef<FileRef | null>(null);
  return (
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
  );
}
