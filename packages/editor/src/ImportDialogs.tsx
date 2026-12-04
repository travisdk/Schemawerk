// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { BinaryImporterHost } from './BinaryImporterHost';
import { ImportFlowDialogs } from './ImportFlowDialogs';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';
import { TextImporterHost } from './TextImporterHost';
import type { DialogSetters, DialogState } from './useDialogs';

/** Import af tekst, binære filer (.xmind m.fl.) og filer valgt direkte. Den åbne vises. */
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
  const { importer, binaryImporter, importFlow } = state;
  const host = { store, platform, set, refocus, after };
  return (
    <>
      {importer && <TextImporterHost {...host} importer={importer} />}
      <ImportFlowDialogs {...host} flow={importFlow} />
      {binaryImporter && <BinaryImporterHost {...host} importer={binaryImporter} />}
    </>
  );
}
