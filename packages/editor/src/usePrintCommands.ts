// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import type { PlatformServices } from './platform';
import { printPrepared, savePdfFile } from './print-actions';
import type { EditorStore } from './store';
import type { PreparedState } from './usePreparedPrint';

export interface PrintCommands {
  /** Siderne er klar, og intet andet er i gang. */
  readonly ready: boolean;
  /** Udskrift kunne ikke lade sig gøre; tilbyd at gemme PDF'en og åbne den. */
  readonly unavailable: boolean;
  save(): Promise<void>;
  print(): Promise<void>;
  saveAndOpen(): Promise<void>;
}

/** Dialogens handlinger: gem PDF, udskriv, og reserven når udskrift ikke kan lade sig gøre. */
export function usePrintCommands(
  store: EditorStore,
  platform: PlatformServices,
  state: PreparedState,
  onClose: () => void,
): PrintCommands {
  const [working, setWorking] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const { prepared } = state;
  const ready = prepared !== null && !state.busy && !working;

  const run = async (task: () => Promise<void>) => {
    if (!ready) return;
    setWorking(true);
    try {
      await task();
    } finally {
      setWorking(false);
    }
  };
  const saveThenClose = (open: boolean) =>
    run(async () => {
      if (prepared && (await savePdfFile(store, platform, prepared, open))) onClose();
    });

  return {
    ready,
    unavailable,
    save: () => saveThenClose(false),
    saveAndOpen: () => saveThenClose(true),
    print: () =>
      run(async () => {
        if (!prepared) return;
        setUnavailable((await printPrepared(store, platform, prepared)) === 'unavailable');
      }),
  };
}
