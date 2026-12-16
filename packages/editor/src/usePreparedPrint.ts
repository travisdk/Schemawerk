// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useState } from 'react';
import {
  lucideNamesIn,
  PageSetupError,
  type PageSetup,
  type PdfService,
  type PreparedPrint,
} from '@schemawerk/core';
import { errorText } from './errors';
import { currentTheme } from './export-actions';
import { baseFileName } from './file-actions';
import { levelSheets } from './level-sheets';
import { lucideMarkupFor } from './lucide-library';
import { t } from './messages';
import { selectedIds, type EditorStore } from './store';

export interface PreparedState {
  /** Senest forberedte sider; bliver stående mens nye regnes ud. */
  readonly prepared: PreparedPrint | null;
  readonly busy: boolean;
  readonly error: string | null;
}

/** Ventetid før siderne regnes ud igen, så indtastning i et talfelt ikke starter et hav af kørsler. */
const SETTLE_MS = 150;

const SETUP_ERRORS = {
  margins: 'print.errorMargins',
  tooManyPages: 'print.errorPages',
  emptySelection: 'print.errorSelection',
} as const;

const messageFor = (error: unknown) =>
  error instanceof PageSetupError
    ? t(SETUP_ERRORS[error.code])
    : t('print.errorFailed', { message: errorText(error) });

async function prepare(store: EditorStore, service: PdfService, setup: PageSetup) {
  const state = store.getState();
  const levels = setup.levels === 'all' ? levelSheets(state.type, state.doc) : null;
  return service.prepare({
    type: state.type,
    doc: state.doc,
    setup,
    selection: selectedIds(state),
    scope: state.scope,
    ...(levels ? { levels } : {}),
    currentTheme: currentTheme(),
    name: baseFileName(state.fileName, state.doc),
    date: new Date(),
    icons: await lucideMarkupFor(lucideNamesIn(state.doc.nodes)),
  });
}

/** Siderne for opsætningen; regnes ud igen når den ændres. */
export function usePreparedPrint(
  store: EditorStore,
  service: PdfService,
  setup: PageSetup,
): PreparedState {
  const [state, setState] = useState<PreparedState>({ prepared: null, busy: true, error: null });
  useEffect(() => {
    let stale = false;
    setState((s) => ({ ...s, busy: true }));
    const timer = setTimeout(() => {
      prepare(store, service, setup).then(
        (prepared) => !stale && setState({ prepared, busy: false, error: null }),
        (error) => !stale && setState({ prepared: null, busy: false, error: messageFor(error) }),
      );
    }, SETTLE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [store, service, setup]);
  return state;
}
