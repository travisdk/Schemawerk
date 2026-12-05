// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, type Download, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { welcome } from './helpers';

export interface PdfPage {
  /** Sidens størrelse i hele millimeter. */
  readonly size: readonly [number, number];
  readonly text: string;
}

export async function readPdfBytes(bytes: Uint8Array): Promise<PdfPage[]> {
  const loading = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  const pdf = await loading.promise;
  const pages: PdfPage[] = [];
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

export async function readDownload(download: Download): Promise<PdfPage[]> {
  return readPdfBytes(await readFile(await download.path()));
}

export async function openExample(page: Page, type: string, name: string) {
  await page.goto('/');
  await welcome(page)
    .getByRole('region', { name: 'Examples' })
    .getByRole('group', { name: type })
    .getByRole('button', { name, exact: true })
    .click();
  await expect(page.locator('[data-testid="diagram-node"]').first()).toBeVisible();
}

export const dialog = (page: Page) => page.getByRole('dialog', { name: 'PDF and print' });
export const previewPages = (page: Page) => dialog(page).locator('.dmx-preview-page');
export const summary = (page: Page) => dialog(page).getByRole('status');

export async function openFromMenu(page: Page, item: 'PDF…' | 'Print…') {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: item }).click();
  await expect(previewPages(page).first()).toBeVisible();
}

export async function savePdf(page: Page): Promise<Download> {
  const save = dialog(page).getByRole('button', { name: 'Save PDF', exact: true });
  await expect(save).toHaveAttribute('aria-disabled', 'false');
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  return download;
}
