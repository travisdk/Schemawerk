// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { node, readAutosave } from './helpers';
import {
  dialog,
  openExample,
  openFromMenu,
  previewPages,
  readDownload,
  readPdfBytes,
  savePdf,
  summary,
} from './pdf-helpers';

const open = (page: Page) => openExample(page, 'UML class diagram', 'Webshop');
const field = (page: Page, name: string) => dialog(page).getByLabel(name, { exact: true });
const group = (page: Page, name: string) => dialog(page).getByRole('group', { name });

test.describe('PDF-dialogen', () => {
  test('åbnes fra Eksport-menuen, opdaterer forhåndsvisningen og gemmer en PDF', async ({
    page,
  }) => {
    await open(page);
    await openFromMenu(page, 'PDF…');
    await expect(summary(page)).toHaveText('1 page, 297 × 210 mm');

    await field(page, 'Page size').selectOption('a3');
    await expect(summary(page)).toHaveText('1 page, 420 × 297 mm');
    await field(page, 'Orientation').selectOption('portrait');
    await expect(summary(page)).toHaveText('1 page, 297 × 420 mm');
    await field(page, 'Page size').selectOption('a5');
    await field(page, 'Scale').selectOption('percent');
    await field(page, 'Percent').fill('200');
    await expect(summary(page)).toContainText('pages (');
    expect(await previewPages(page).count()).toBeGreaterThan(1);
    await field(page, 'Percent').fill('20');
    await expect(previewPages(page)).toHaveCount(1);
    await group(page, 'Header').getByLabel('File name').check();
    await group(page, 'Footer').getByLabel('Page number').check();
    await expect(previewPages(page).first()).toContainText('Page 1 of 1');

    const download = await savePdf(page);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
    const pages = await readDownload(download);
    expect(pages).toHaveLength(1);
    expect(pages[0]?.size).toEqual([148, 210]);
    expect(pages[0]?.text).toContain('Page 1 of 1');
    expect(pages[0]?.text).toContain('Customer');
    await expect(dialog(page)).toBeHidden();
  });

  test('husker indstillingerne efter genindlæsning', async ({ page }) => {
    await open(page);
    await openFromMenu(page, 'PDF…');
    await field(page, 'Page size').selectOption('letter');
    await field(page, 'Left').fill('25');
    await group(page, 'Footer').getByLabel('Date').check();
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    // Dokumentet gendannes fra autosave efter genindlæsningen.
    await expect.poll(() => readAutosave(page)).not.toBeNull();
    await page.reload();
    await openFromMenu(page, 'PDF…');
    await expect(field(page, 'Page size')).toHaveValue('letter');
    await expect(field(page, 'Left')).toHaveValue('25');
    await expect(group(page, 'Footer').getByLabel('Date')).toBeChecked();
  });

  test('kan nøjes med det markerede', async ({ page }) => {
    await open(page);
    await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } });
    await openFromMenu(page, 'PDF…');
    await expect(field(page, 'Selected elements only')).toBeDisabled();
    await page.keyboard.press('Escape');
    await node(page, 'Customer').click();
    await openFromMenu(page, 'PDF…');
    await field(page, 'Selected elements only').check();
    await expect(previewPages(page).first()).not.toContainText('OrderLine');
    const [first] = await readDownload(await savePdf(page));
    expect(first?.text).toContain('Customer');
    expect(first?.text).not.toContain('OrderLine');
  });

  test('er lys i mørkt tema, medmindre temaet bevares', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('schemawerk.preferences', JSON.stringify({ theme: 'dark' })),
    );
    await open(page);
    await openFromMenu(page, 'PDF…');
    const paper = previewPages(page).first().locator('svg > rect').first();
    await expect(paper).toHaveAttribute('fill', '#ffffff');
    await field(page, 'Keep the current theme').check();
    await expect(paper).not.toHaveAttribute('fill', '#ffffff');
  });

  test('forklarer en opsætning uden plads', async ({ page }) => {
    await open(page);
    await openFromMenu(page, 'PDF…');
    await field(page, 'Left').fill('200');
    await field(page, 'Right').fill('200');
    await expect(dialog(page).getByRole('alert')).toHaveText(
      'The margins leave no room for the diagram.',
    );
    await expect(
      dialog(page).getByRole('button', { name: 'Save PDF', exact: true }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  test('PDF-biblioteket og skrifterne hentes først, når dialogen åbnes', async ({ page }) => {
    const loaded: string[] = [];
    page.on('request', (request) => loaded.push(request.url()));
    const heavy = () => loaded.filter((url) => /\/pdf-[\w-]+\.js|\.ttf|webp_dec/.test(url));
    await open(page);
    await page.waitForLoadState('networkidle');
    expect(heavy()).toEqual([]);
    await openFromMenu(page, 'PDF…');
    expect(heavy().some((url) => url.includes('/pdf-'))).toBe(true);
    expect(heavy().some((url) => url.endsWith('.ttf'))).toBe(true);
  });
});

/** Tæller kald til window.print uden at åbne en rigtig dialog. */
async function stubPrint(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { printed: number };
    w.printed = 0;
    window.print = () => void w.printed++;
  });
}
const printed = (page: Page) =>
  page.evaluate(() => (window as unknown as { printed: number }).printed);
const sheets = (page: Page) => page.locator('#dmx-print-root > .dmx-print-page');

test.describe('udskrift', () => {
  test('Ctrl+P åbner dialogen, og udskrift sender samme sider til systemet', async ({
    page,
    browserName,
  }) => {
    await stubPrint(page);
    await open(page);
    await page.keyboard.press('ControlOrMeta+p');
    await expect(previewPages(page).first()).toBeVisible();
    await field(page, 'Scale').selectOption('percent');
    await field(page, 'Percent').fill('200');
    await expect(summary(page)).toContainText('pages (');
    const count = await previewPages(page).count();
    const print = dialog(page).getByRole('button', { name: 'Print…' });
    await expect(print).toHaveAttribute('aria-disabled', 'false');
    await print.click();
    await expect.poll(() => printed(page)).toBe(1);
    await expect(sheets(page)).toHaveCount(count);
    await expect(sheets(page).first()).toBeHidden();
    const css = await page.locator('#dmx-print-root style').textContent();
    expect(css).toContain('@page { size: 297mm 210mm; margin: 0; }');

    // Chromium kan lave udskriften som PDF: samme antal sider og samme papir, og intet af appen.
    if (browserName === 'chromium') {
      const output = await readPdfBytes(await page.pdf({ preferCSSPageSize: true }));
      expect(output).toHaveLength(count);
      expect(output.map((p) => p.size)).toEqual(Array(count).fill([297, 210]));
      expect(output[0]?.text).toContain(`Page 1 of ${count}`);
      expect(output.map((p) => p.text).join(' ')).not.toContain('Export');
    }
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page.locator('#dmx-print-root')).toHaveCount(0);
  });

  test('Ctrl+P i dialogen udskriver', async ({ page }) => {
    await stubPrint(page);
    await open(page);
    await openFromMenu(page, 'Print…');
    await expect(dialog(page).getByRole('button', { name: 'Print…' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    await field(page, 'Top').focus();
    await page.keyboard.press('ControlOrMeta+p');
    await expect.poll(() => printed(page)).toBe(1);
  });

  test('tilbyder PDF-filen, hvis udskriften ikke kan startes', async ({ page }) => {
    await page.addInitScript(() => {
      window.print = () => {
        throw new Error('no printer');
      };
    });
    await open(page);
    await openFromMenu(page, 'Print…');
    const print = dialog(page).getByRole('button', { name: 'Print…' });
    await expect(print).toHaveAttribute('aria-disabled', 'false');
    await print.click();
    await expect(dialog(page).getByText('Printing is not available here')).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog(page).getByRole('button', { name: 'Save PDF and open' }).click(),
    ]);
    expect(await readDownload(download)).toHaveLength(1);
  });
});
