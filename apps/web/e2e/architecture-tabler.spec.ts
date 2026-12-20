// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  expectViewportSettled,
  node,
  openApp,
  useFallbackFileApi as fallbackFileApi,
} from './helpers';

const icons = (page: Page) => page.getByRole('dialog', { name: 'Choose icon' });
const results = (page: Page) => icons(page).locator('.dmx-icon-results .dmx-icon-button');
const setFilter = (page: Page) => icons(page).getByRole('combobox', { name: 'Icon set' });

async function start(page: Page) {
  await fallbackFileApi(page);
  await openApp(page, 'Architecture overview');
  await expectViewportSettled(page);
}

/** Eksporterer PNG via Export-menuen og returnerer filens bytes. */
async function exportPng(page: Page): Promise<Buffer> {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const saving = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /PNG/ }).click();
  const bytes = await readFile(await (await saving).path());
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');
  return bytes;
}

test('et dansk søgeord, der kun findes i Tabler, finder ikonet; det vælges med tastaturet, vises og overlever gem, åbning og PNG', async ({
  page,
}) => {
  await start(page);
  await node(page, 'Component').click();
  const withoutIcon = await exportPng(page);

  // Alt+I åbner ikonvælgeren med søgefeltet i fokus; «stopur» findes kun i Tabler.
  await page.keyboard.press('Alt+i');
  await expect(icons(page).getByRole('searchbox')).toBeFocused();
  await icons(page).getByRole('searchbox').fill('stopur');
  await expect(results(page)).toHaveCount(1);
  const stopwatch = icons(page).getByRole('button', { name: 'stopwatch', exact: true });
  await expect(stopwatch).toBeVisible();
  // Hovertippet viser sættet.
  await expect(stopwatch).toHaveAttribute('title', 'stopwatch · Tabler');

  // Filteret: Lucide har ingen «stopur», Tabler har det.
  await setFilter(page).selectOption('lucide');
  await expect(icons(page).getByText('No icons match')).toBeVisible();
  await setFilter(page).selectOption('tabler');
  await expect(results(page)).toHaveCount(1);
  await setFilter(page).selectOption('all');
  await expect(results(page)).toHaveCount(1);

  // Et navn i begge sæt vises én gang, som Lucide.
  await icons(page).getByRole('searchbox').fill('sky');
  const cloud = icons(page).getByRole('button', { name: 'cloud', exact: true });
  await expect(cloud).toHaveCount(1);
  await expect(cloud).toHaveAttribute('title', 'cloud · Lucide');
  await setFilter(page).selectOption('tabler');
  await expect(cloud).toHaveAttribute('title', 'cloud · Tabler');
  await setFilter(page).selectOption('all');

  // Tastaturet: søg igen, pil ned til gitteret, Enter vælger.
  await icons(page).getByRole('searchbox').fill('stopur');
  await icons(page).getByRole('searchbox').press('ArrowDown');
  await expect(stopwatch).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(icons(page)).toBeHidden();
  await expect(node(page, 'Component').locator('[data-icon="tabler:stopwatch"] svg')).toBeVisible();

  // Gem, luk og åbn igen: ikonet er der stadig.
  const saving = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const saved = await readFile(await (await saving).path(), 'utf8');
  expect(saved).toContain('"tabler:stopwatch"');
  expect(saved).not.toContain('<path');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Architecture overview', exact: true }).click();
  await expect(node(page, 'Component').locator('[data-icon]')).toHaveCount(0);
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (
    await chooser
  ).setFiles({
    name: 'tabler.swerk',
    mimeType: 'application/json',
    buffer: Buffer.from(saved),
  });
  await expect(node(page, 'Component').locator('[data-icon="tabler:stopwatch"] svg')).toBeVisible();
  await expectViewportSettled(page);

  // PNG: ikonet er med, så billedet afviger fra eksporten før ikonet blev valgt.
  const withIcon = await exportPng(page);
  expect(withIcon.equals(withoutIcon)).toBe(false);
});
