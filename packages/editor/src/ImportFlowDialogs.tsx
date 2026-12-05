// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { importBytes, importText } from './file-actions';
import type { ImportFlow } from './file-import-actions';
import { BinaryImportDialog } from './BinaryImportDialog';
import { ImportChoiceDialog } from './ImportChoiceDialog';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';
import type { DialogSetters } from './useDialogs';

/** Dialogen for en filimport der venter på et valg: formatliste, eller ark for en binær fil. */
export function ImportFlowDialogs({
  store,
  platform,
  flow,
  set,
  refocus,
  after,
}: {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly flow: ImportFlow | null;
  readonly set: DialogSetters;
  readonly refocus: () => void;
  readonly after: <T>(promise: Promise<T>) => Promise<T>;
}) {
  const close = () => {
    set.setImportFlow(null);
    refocus();
  };
  if (flow?.kind === 'choose') {
    return (
      <ImportChoiceDialog
        candidates={flow.candidates}
        onClose={close}
        onChoose={(chosen) => {
          set.setImportFlow(null);
          void after(importText(store, platform, flow.text, chosen.id, flow.base));
        }}
      />
    );
  }
  if (flow?.kind === 'binary') {
    return (
      <BinaryImportDialog
        importer={flow.importer}
        preset={flow.file}
        platform={platform}
        onClose={close}
        onImport={(file, sheet) => {
          set.setImportFlow(null);
          void after(importBytes(store, platform, file.bytes, flow.importer, sheet));
        }}
      />
    );
  }
  return null;
}
