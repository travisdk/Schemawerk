// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef, useState } from 'react';
import type { CodeImportService } from '@schemawerk/core';
import { sourceRequest } from './code-choice';
import { focusKey } from './code-focus-store';
import { errorText } from './errors';
import type { PlatformServices } from './platform';
import { forgetSource } from './source-actions';
import type { RecalledSource } from './source-memory';
import type { EditorStore } from './store';
import type { useCodeFiles } from './useCodeFiles';

export interface SourceState {
  /** ready: læst; reminder: kun navnet huskes; permission: kræver et klik; missing: kan ikke læses. */
  readonly kind: 'none' | 'ready' | 'reminder' | 'permission' | 'missing';
  readonly label: string;
}

const NONE: SourceState = { kind: 'none', label: '' };

/**
 * Den huskede placering i opdateringsdialogen: læses uden at spørge, når den kan, og ellers
 * forklares hvorfor ikke. Vælger brugeren selv en anden, gælder den.
 */
export function useRememberedSource(
  store: EditorStore,
  service: CodeImportService,
  platform: PlatformServices,
  code: ReturnType<typeof useCodeFiles>,
) {
  const [state, setState] = useState<SourceState>(NONE);
  const recalled = useRef<RecalledSource | null>(null);
  /** Stiger, når brugeren selv vælger eller glemmer; så ignoreres en læsning, der er i gang. */
  const generation = useRef(0);
  const started = useRef(false);

  const read = async () => {
    const source = recalled.current;
    if (!source?.read) return;
    const mine = generation.current;
    try {
      const set = await source.read(sourceRequest(service));
      if (mine !== generation.current) return;
      if (!set) return setState({ kind: 'missing', label: source.label });
      await code.load(set.files, focusKey(set.files, set.root), set.location);
      setState({ kind: 'ready', label: set.root ?? source.label });
    } catch (e) {
      code.setError(errorText(e));
    }
  };

  const recall = async () => {
    const { doc, fileRef } = store.getState();
    const codeSource = doc.metadata.codeSource;
    const source = await platform.sources?.recall(
      { id: doc.id, ...(codeSource ? { codeSource } : {}) },
      fileRef,
    );
    if (!source || generation.current > 0) return;
    recalled.current = source;
    if (!source.read) setState({ kind: 'reminder', label: source.label });
    else if (source.needsPermission) setState({ kind: 'permission', label: source.label });
    else await read();
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void recall().catch((e: unknown) => code.setError(errorText(e)));
  });

  const replaced = () => {
    generation.current++;
    setState(NONE);
  };
  const forget = async () => {
    replaced();
    code.setLocation(undefined);
    await forgetSource(store, platform);
  };

  return { state, grant: read, replaced, forget };
}
