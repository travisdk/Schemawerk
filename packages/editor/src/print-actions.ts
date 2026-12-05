// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PreparedPrint } from '@schemawerk/core';
import { errorText } from './errors';
import { baseFileName } from './file-actions';
import { t } from './messages';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';

const fileBase = (store: EditorStore) =>
  baseFileName(store.getState().fileName, store.getState().doc);

/** Gemmer PDF'en. Returnerer false hvis brugeren fortryder, eller det mislykkes (med besked). */
export async function savePdfFile(
  store: EditorStore,
  platform: PlatformServices,
  prepared: PreparedPrint,
  open = false,
): Promise<boolean> {
  const state = store.getState();
  try {
    const data = await prepared.toPdf();
    const suggestedName = `${fileBase(store)}.pdf`;
    const ok = platform.savePdf
      ? await platform.savePdf({ data, suggestedName, open })
      : await platform.exportFile({
          data,
          suggestedName,
          mimeType: 'application/pdf',
          filters: [{ name: 'PDF', extensions: ['pdf'] }],
        });
    if (ok) state.notify('info', t('notice.exportedAs', { format: 'PDF' }));
    return ok;
  } catch (error) {
    state.notify('error', t('notice.exportFailed', { message: errorText(error) }));
    return false;
  }
}

/** Udskriver siderne; 'unavailable' når platformen ikke kan, eller udskriften ikke kunne startes. */
export async function printPrepared(
  store: EditorStore,
  platform: PlatformServices,
  prepared: PreparedPrint,
): Promise<'printed' | 'unavailable'> {
  if (!platform.printPages) return 'unavailable';
  try {
    return await platform.printPages({
      title: fileBase(store),
      pageWidth: prepared.pageWidth,
      pageHeight: prepared.pageHeight,
      pages: prepared.pages,
      fonts: prepared.fonts,
    });
  } catch (error) {
    store.getState().notify('error', t('print.errorFailed', { message: errorText(error) }));
    return 'unavailable';
  }
}
