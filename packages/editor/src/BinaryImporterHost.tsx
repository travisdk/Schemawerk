// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { TextImport } from '@schemawerk/core';
import { BinaryImportDialog } from './BinaryImportDialog';
import { importBytes } from './file-actions';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';
import type { DialogSetters } from './useDialogs';

/** Dialogen for en binær importør (XMind m.fl.), der vælger sin fil selv. */
export function BinaryImporterHost({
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
  return (
    <BinaryImportDialog
      importer={importer}
      platform={platform}
      onClose={() => {
        set.setBinaryImporter(null);
        refocus();
      }}
      onImport={(file, sheet) => {
        set.setBinaryImporter(null);
        void after(importBytes(store, platform, file.bytes, importer, sheet));
      }}
    />
  );
}
