// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface ReadPage {
  /** Sidens størrelse i hele millimeter. */
  readonly size: readonly [number, number];
  readonly text: string;
}

export async function readPdf(path: string): Promise<ReadPage[]> {
  const loading = getDocument({ data: new Uint8Array(readFileSync(path)), useSystemFonts: false });
  const pdf = await loading.promise;
  const pages: ReadPage[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const [, , width = 0, height = 0] = page.view;
    const content = await page.getTextContent();
    pages.push({
      size: [Math.round((width * 25.4) / 72), Math.round((height * 25.4) / 72)],
      text: content.items.map((item) => ('str' in item ? item.str : '')).join(' '),
    });
  }
  await loading.destroy();
  return pages;
}
