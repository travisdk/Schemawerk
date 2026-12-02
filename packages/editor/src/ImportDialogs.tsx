// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useRef } from 'react';
import { BinaryImportDialog } from './BinaryImportDialog';
import { importBytes, importText } from './file-actions';
import type { FileRef, PlatformServices } from './platform';
import { ImportDialog } from './ImportDialog';
import type { EditorStore } from './store';
import type { DialogSetters, DialogState } from './useDialogs';

/** Import af tekst og binære filer (.xmind m.fl.). Den åbne vises. */
export function ImportDialogs({
  store,
  platform,
  state,
  set,
  refocus,
  after,
}: {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly state: DialogState;
  readonly set: DialogSetters;
  readonly refocus: () => void;
  readonly after: <T>(promise: Promise<T>) => Promise<T>;
}) {
  const { importer, binaryImporter } = state;
  // Filen importteksten kom fra (så billeder ved siden af den kan findes).
  const importBase = useRef<FileRef | null>(null);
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
    </>
  );
}
