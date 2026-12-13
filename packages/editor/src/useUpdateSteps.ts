// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeImportService } from '@schemawerk/core';
import type { PlatformServices } from './platform';
import { rememberSource } from './source-actions';
import type { EditorStore } from './store';
import type { useCodeFiles } from './useCodeFiles';
import { useCodeUpdate } from './useCodeUpdate';
import { useRememberedSource } from './useRememberedSource';

/**
 * Opdateringsdialogens trin: hent koden (den huskede placering eller et nyt valg), vis
 * ændringerne og anvend dem. Placeringen huskes, når den har været brugt: ved opdatering, eller
 * når koden allerede passer til diagrammet.
 */
export function useUpdateSteps(
  store: EditorStore,
  service: CodeImportService,
  platform: PlatformServices,
  code: ReturnType<typeof useCodeFiles>,
  onClose: () => void,
) {
  const update = useCodeUpdate(store, service, code.setError);
  const source = useRememberedSource(store, service, platform, code);
  const remember = () => {
    const { doc, fileRef } = store.getState();
    void rememberSource(platform, doc.id, code.location, fileRef);
  };
  /** Et nyt valg af kode gælder i stedet for den huskede placering og tidligere ændringslister. */
  const restart = () => {
    source.replaced();
    update.reset();
  };
  return {
    update,
    source,
    restart,
    pick: (mode: 'directory' | 'files') => {
      restart();
      return code.pick(mode);
    },
    preview: async () => {
      const next = await update.preview(code.chosen, code.choice);
      if (next && next.changes.length === 0) remember();
    },
    apply: () => {
      if (!update.apply()) return;
      remember();
      onClose();
    },
  };
}
