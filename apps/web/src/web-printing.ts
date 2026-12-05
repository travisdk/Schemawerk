// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { printInBrowser, type PlatformServices } from '@schemawerk/editor';
import { download } from './web-platform';

/** Udskrift og PDF i browseren: browserens udskriftsdialog, og PDF'en downloades. */
export function createWebPrinting(): Pick<PlatformServices, 'printPages' | 'savePdf'> {
  return {
    async printPages(request) {
      await printInBrowser(request);
      return 'printed';
    },
    async savePdf({ data, suggestedName }) {
      download(new Blob([new Uint8Array(data)], { type: 'application/pdf' }), suggestedName);
      return true;
    },
  };
}
