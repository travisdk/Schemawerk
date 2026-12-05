// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { invoke } from '@tauri-apps/api/core';
import { ask, save } from '@tauri-apps/plugin-dialog';
import { exists, writeFile } from '@tauri-apps/plugin-fs';
import {
  isMac,
  mountPrint,
  printInBrowser,
  type PlatformServices,
  type PrintRequest,
  type SavePdfRequest,
} from '@schemawerk/editor';
import { t } from './messages';

/**
 * Udskrift og PDF på desktop. Linux: GTK's udskriftsdialog med den valgte papirstørrelse.
 * Windows: WebView2's udskriftsdialog. macOS kan ikke holde sideopsætningen, så dér tilbyder
 * dialogen at gemme PDF'en og åbne den.
 */
async function printPages(request: PrintRequest): Promise<'printed' | 'unavailable'> {
  if (isMac) return 'unavailable';
  if (navigator.userAgent.includes('Windows')) {
    await printInBrowser(request);
    return 'printed';
  }
  const { pageWidth, pageHeight } = request;
  const unmount = await mountPrint(request, { webkitGtk: true });
  try {
    await invoke('print_webview', {
      widthMm: Math.min(pageWidth, pageHeight),
      heightMm: Math.max(pageWidth, pageHeight),
    });
    return 'printed';
  } finally {
    unmount();
  }
}

/** Gem-dialogen spørger selv om overskrivning; tilføjes endelsen bagefter, spørger vi her. */
async function choosePath(suggestedName: string): Promise<string | null> {
  const chosen = await save({
    defaultPath: suggestedName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (!chosen) return null;
  if (chosen.toLowerCase().endsWith('.pdf')) return chosen;
  const path = `${chosen}.pdf`;
  if (!(await exists(path))) return path;
  const replace = await ask(t('pdf.overwrite', { file: path.split(/[\\/]/).pop() ?? path }), {
    title: 'Schemawerk',
    kind: 'warning',
    okLabel: t('code.replace'),
    cancelLabel: t('confirm.cancel'),
  });
  return replace ? path : null;
}

async function savePdf({ data, suggestedName, open }: SavePdfRequest): Promise<boolean> {
  const path = await choosePath(suggestedName);
  if (!path) return false;
  await writeFile(path, data);
  if (open) await invoke('open_pdf', { path });
  return true;
}

export function createTauriPrinting(): Pick<PlatformServices, 'printPages' | 'savePdf'> {
  return { printPages, savePdf };
}
