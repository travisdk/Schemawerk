// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  expectViewportSettled,
  newDocument,
  node,
  openApp,
  useFallbackFileApi as fallbackFileApi,
} from './helpers';

const store = (page: Page) => node(page, 'Ordrer');
const marks = (page: Page) => page.locator('[data-copy-mark]');

async function start(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await fallbackFileApi(page);
  await openApp(page);
  await newDocument(page, 'Data flow diagram');
  await page.getByRole('button', { name: 'New data store', exact: true }).click();
  await page.locator('.dfd-input').fill('Ordrer');
  await page.keyboard.press('Enter');
  await expect(store(page)).toBeVisible();
  await expectViewportSettled(page);
}

async function insertCopy(page: Page) {
  await store(page).first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Insert copy of data store' }).click();
  await expect(store(page)).toHaveCount(2);
  await expectViewportSettled(page);
}

async function chooseNotation(page: Page, name: RegExp) {
  await page.getByRole('button', { name: 'Notation' }).click();
  await page.getByRole('menuitemcheckbox', { name }).click();
  await expectViewportSettled(page);
}

async function exportSvg(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Export levels' });
  await dialog.getByRole('radio', { name: 'This level' }).check();
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  return readFile((await (await pending).path()) ?? '', 'utf8');
}

test('indsæt kopi af datalager: begge markeres som kopier i begge notationer', async ({ page }) => {
  await start(page);
  await expect(store(page)).not.toContainText('*');
  await insertCopy(page);

  // Kopien står ved siden af originalen og er markeret.
  const [first, second] = [
    await store(page).nth(0).boundingBox(),
    await store(page).nth(1).boundingBox(),
  ];
  if (!first || !second) throw new Error('mangler boks');
  expect(second.x).toBeGreaterThan(first.x + first.width);
  expect(second.y).toBeCloseTo(first.y, 0);
  await expect(page.locator('.dfd-selected')).toHaveCount(1);

  // Yourdon/DeMarco: stjerne ved navnet på begge.
  await expect(store(page).nth(0)).toContainText('Ordrer *');
  await expect(store(page).nth(1)).toContainText('Ordrer *');
  expect((await exportSvg(page)).match(/>Ordrer \*</g)).toHaveLength(2);

  // Gane & Sarson: samme id og en ekstra lodret streg i venstre side af id-feltet.
  await chooseNotation(page, /Gane/);
  await expect(store(page).getByText('D1', { exact: true })).toHaveCount(2);
  await expect(store(page).first()).not.toContainText('*');
  await expect(marks(page)).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    const element = await store(page).nth(i).boundingBox();
    const mark = await store(page).nth(i).locator('[data-copy-mark]').boundingBox();
    if (!element || !mark) throw new Error('mangler boks');
    expect(mark.x).toBeGreaterThan(element.x);
    expect(mark.x - element.x).toBeLessThan(element.width * 0.1);
    // Stregen går hele vejen ned; boksen tæller stregens bredde med (tykkere på det markerede).
    expect(Math.abs(mark.height - element.height)).toBeLessThanOrEqual(3);
  }
  expect((await exportSvg(page)).match(/data-copy-mark/g)).toHaveLength(2);

  // Fortryd fjerner kopien og dermed markeringen.
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(store(page)).toHaveCount(1);
  await expect(marks(page)).toHaveCount(0);
});
