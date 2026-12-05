// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PdfProvider } from '@schemawerk/core';
import { errorText } from './errors';
import { t } from './messages';
import type { PrintIntent } from './PrintDialog';
import type { EditorStore } from './store';
import type { DialogSetters } from './useDialogs';

/** `openPrint` i EditorApi: findes kun når værten leverer en PDF-tjeneste, som indlæses her. */
export function printApi(
  store: EditorStore,
  pdf: PdfProvider | undefined,
  dialogs: DialogSetters,
): { openPrint?: (intent: PrintIntent) => void } {
  if (!pdf) return {};
  return {
    openPrint: (intent) => {
      if (store.getState().welcome) return;
      pdf().then(
        (service) => dialogs.setPrint({ service, intent }),
        (error) =>
          store.getState().notify('error', t('print.errorFailed', { message: errorText(error) })),
      );
    },
  };
}
