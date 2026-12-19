// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleRegistry } from '@schemawerk/core';
import type { AboutInfo } from './AboutDialog';
import { CodeDialogs } from './CodeDialogs';
import { ImportDialogs } from './ImportDialogs';
import { InfoDialogs } from './InfoDialogs';
import { NodeIconDialog } from './NodeIconDialog';
import type { PlatformServices } from './platform';
import { ExportLevelsDialog } from './ExportLevelsDialog';
import { PrintDialog } from './PrintDialog';
import type { EditorStore } from './store';
import type { DialogSetters, DialogState } from './useDialogs';

export interface EditorDialogsProps {
  readonly store: EditorStore;
  readonly platform: PlatformServices;
  readonly about: AboutInfo;
  readonly state: DialogState;
  readonly set: DialogSetters;
  readonly refocus: () => void;
  readonly after: <T>(promise: Promise<T>) => Promise<T>;
  readonly examples: ExampleRegistry | undefined;
}

/** De åbne dialoger: import, kode, info (ikoner, noter, om og indstillinger) og PDF/udskrift. Kun den åbne vises. */
export function EditorDialogs(props: EditorDialogsProps) {
  const { store, platform, state, set, refocus, after, about } = props;
  return (
    <>
      <ImportDialogs
        store={store}
        platform={platform}
        state={state}
        set={set}
        refocus={refocus}
        after={after}
      />
      <CodeDialogs
        store={store}
        platform={platform}
        state={state}
        set={set}
        refocus={refocus}
        examples={props.examples}
      />
      <InfoDialogs store={store} about={about} state={state} set={set} refocus={refocus} />
      <NodeIconDialog refocus={refocus} />
      {state.exportKind && (
        <ExportLevelsDialog
          kind={state.exportKind}
          store={store}
          platform={platform}
          onClose={() => {
            set.setExportKind(null);
            refocus();
          }}
        />
      )}
      {state.print && (
        <PrintDialog
          store={store}
          platform={platform}
          {...state.print}
          onClose={() => {
            set.setPrint(null);
            refocus();
          }}
        />
      )}
    </>
  );
}
