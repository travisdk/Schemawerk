// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleRegistry } from '@schemawerk/core';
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
  examples,
}: {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly state: DialogState;
  readonly set: DialogSetters;
  readonly refocus: () => void;
  readonly examples: ExampleRegistry | undefined;
}) {
  const { codeService, updateService, exportService } = state;
  const close = (clear: (value: null) => void) => () => {
    clear(null);
    refocus();
  };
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
          examples={examples}
          onClose={close(set.setUpdateService)}
        />
      )}
      {exportService && (
        <CodeExportDialog
          service={exportService}
          diagramType={store.getState().type.id}
          doc={store.getState().doc}
          platform={platform}
          onClose={close(set.setExportService)}
        />
      )}
    </>
  );
}
