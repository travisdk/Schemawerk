// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { node, openApp, useFallbackFileApi } from './helpers';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#3a7"/></svg>';

/** Indsæt et billede som om det var kopieret til udklipsholderen. */
async function pasteImage(page: Page, svg: string) {
  await page.evaluate((text) => {
    const data = new DataTransfer();
    data.items.add(new File([text], 'pic.svg', { type: 'image/svg+xml' }));
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }));
  }, svg);
}

const imageOn = (page: Page, text: string) => node(page, text).locator('.mm-image');

test('billede indsættes via udklipsholder, skaleres, fortrydes og gendannes', async ({ page }) => {
  await openApp(page);
  await node(page, 'Central idea').click();
  await pasteImage(page, SVG);
  await expect(imageOn(page, 'Central idea')).toBeVisible();
  expect(await imageOn(page, 'Central idea').getAttribute('width')).toBe('200');

  // Skalér med håndtaget: højden følger billedets sideforhold (2:1).
  const handle = node(page, 'Central idea').locator('.mm-image-handle');
  const box = await handle.boundingBox();
  if (!box) throw new Error('Håndtaget mangler');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 20, { steps: 5 });
  await page.mouse.up();
  const scaled = await imageOn(page, 'Central idea').getAttribute('width');
  expect(Number(scaled)).toBeGreaterThan(200);
  expect(await imageOn(page, 'Central idea').getAttribute('height')).toBe(
    String(Number(scaled) / 2),
  );

  await page.keyboard.press('Control+z');
  await expect(imageOn(page, 'Central idea')).toHaveAttribute('width', '200');
  await page.keyboard.press('Control+Shift+z');
  await expect(imageOn(page, 'Central idea')).toHaveAttribute('width', String(scaled));
});

test('et billede gemmes automatisk og er der efter genindlæsning', async ({ page }) => {
  await openApp(page);
  await node(page, 'Central idea').click();
  await pasteImage(page, SVG);
  await expect(imageOn(page, 'Central idea')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(node(page, 'Central idea')).toBeVisible();
  await expect(imageOn(page, 'Central idea')).toBeVisible();
});

test('eksport som SVG og PNG indeholder billedet', async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
  await node(page, 'Central idea').click();
  await pasteImage(page, SVG);
  await expect(imageOn(page, 'Central idea')).toBeVisible();

  const [svgDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(() => window.schemawerk?.exportAs('svg')),
  ]);
  const svgPath = await svgDownload.path();
  expect(readFileSync(svgPath ?? '', 'utf8')).toContain('<image href="data:image/svg+xml;base64,');

  const [pngDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(() => window.schemawerk?.exportAs('png')),
  ]);
  const png = readFileSync((await pngDownload.path()) ?? '');
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
});
