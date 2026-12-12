// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { CodeExportDialog } from './CodeExportDialog';
import { CodeImportDialog } from './CodeImportDialog';
import { loadCodeImport } from './code-import-actions';
import { CodeUpdateDialog } from './CodeUpdateDialog';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';
import type { DialogSetters, DialogState } from './useDialogs';

/** Kodeimport (C#/TypeScript) og kodeeksport. Den åbne vises. */
export function CodeDialogs({
  store,
  platform,
  state,
  set,
  refocus,
}: {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly state: DialogState;
  readonly set: DialogSetters;
  readonly refocus: () => void;
}) {
  const { codeService, updateService, exportService } = state;
  return (
    <>
      {codeService && (
        <CodeImportDialog
          service={codeService}
          platform={platform}
          shownWarnings={state.codeWarnings}
          onImport={async (result) => {
            const loaded = await loadCodeImport(store, platform, result);
            if (loaded && result.warnings.length > 0) set.setCodeWarnings(result.warnings);
            return loaded;
          }}
          onClose={() => {
            set.setCodeWarnings(null);
            set.setCodeService(null);
            refocus();
          }}
        />
      )}
      {updateService && (
        <CodeUpdateDialog
          store={store}
          service={updateService}
          platform={platform}
          onClose={() => {
            set.setUpdateService(null);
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
    </>
  );
}
