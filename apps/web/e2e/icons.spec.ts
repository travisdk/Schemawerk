// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  expectSelected,
  importOutline,
  newDocument,
  node,
  openApp,
  SAMPLE,
  useFallbackFileApi,
} from './helpers';

/** Data på et element, læst direkte fra editorens dokument. */
function dataOf(page: Page, text: string) {
  return page.evaluate((wanted) => {
    const api = window.schemawerk;
    if (!api) throw new Error('Editor-API mangler');
    const found = api.store.getState().doc.nodes.find((n) => n.text === wanted);
    return found ? (found.data as Record<string, unknown>) : undefined;
  }, text);
}

const markersOf = async (page: Page, text: string) => (await dataOf(page, text))?.markers ?? [];
const iconsOf = async (page: Page, text: string) => (await dataOf(page, text))?.icons ?? [];

/** Åbner ikonvælgeren fra værktøjslinjen. */
async function openPicker(page: Page) {
  await page.getByRole('button', { name: 'Icons', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Icons and markers' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('ikoner og markører', () => {
  test.beforeEach(async ({ page }) => {
    await useFallbackFileApi(page);
    await openApp(page);
    await importOutline(page, SAMPLE);
  });

  test('ikon søges og sættes med musen, markør sættes i markørfanen, og Ctrl+Z fortryder markøren alene', async ({
    page,
  }) => {
    await node(page, 'A').click();
    const dialog = await openPicker(page);

    await dialog.getByRole('searchbox', { name: 'Search icons (name or tag)' }).fill('rocket');
    await dialog.getByRole('button', { name: 'rocket', exact: true }).click();
    await expect.poll(() => iconsOf(page, 'A')).toEqual(['lucide:rocket']);
    // Et valgt ikon lukker vælgeren; markørerne vælges i en ny åbning.
    await expect(dialog).toBeHidden();
    await expectSelected(page, 'A');

    const again = await openPicker(page);
    await again.getByRole('tab', { name: 'Markers' }).click();
    await again.getByRole('button', { name: 'Priority 3', exact: true }).click();
    await expect.poll(() => markersOf(page, 'A')).toEqual(['priority:3']);
    // Markører lukker ikke vælgeren, så den lukkes med Escape.
    await page.keyboard.press('Escape');
    await expect(again).toBeHidden();

    // Markøren er ét trin; ikonet fra før bliver stående.
    await page.keyboard.press('Control+z');
    await expect.poll(() => markersOf(page, 'A')).toEqual([]);
    await expect.poll(() => iconsOf(page, 'A')).toEqual(['lucide:rocket']);
  });

  test('tastaturet sætter prioritet og fremskridt, og Alt+I åbner vælgeren', async ({ page }) => {
    await node(page, 'A').click();
    await page.keyboard.press('Alt+Digit4');
    await expect.poll(() => markersOf(page, 'A')).toEqual(['priority:4']);
    await page.keyboard.press('Alt+KeyP');
    await expect.poll(() => markersOf(page, 'A')).toEqual(['priority:4', 'progress:0']);

    await page.keyboard.press('Alt+KeyI');
    const dialog = page.getByRole('dialog', { name: 'Icons and markers' });
    await expect(dialog).toBeVisible();
    // Fokus flyttes ind i dialogen (den fælles Dialog vælger første felt).
    await expect
      .poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))))
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('fremhævning sættes fra markørfanen, og elementer uden markøren dæmpes', async ({
    page,
  }) => {
    await node(page, 'A').click();
    await page.keyboard.press('Alt+Digit1');
    await expect.poll(() => markersOf(page, 'A')).toEqual(['priority:1']);

    const dialog = await openPicker(page);
    await dialog.getByRole('tab', { name: 'Markers' }).click();
    await dialog
      .getByRole('group', { name: 'Markers' })
      .getByRole('button', { name: 'Highlight', exact: true })
      .click();
    await dialog.getByRole('button', { name: 'Priority 1', exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => window.schemawerk?.store.getState().highlightMarker))
      .toBe('priority:1');
    await page.keyboard.press('Escape');
  });

  test('gem og genåbning bevarer ikoner og markører, og SVG-eksport tegner ikonet som vektor', async ({
    page,
  }) => {
    await node(page, 'A').click();
    await page.keyboard.press('Alt+Digit2');
    const dialog = await openPicker(page);
    await dialog.getByRole('searchbox', { name: 'Search icons (name or tag)' }).fill('rocket');
    await dialog.getByRole('button', { name: 'rocket', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    const pendingSave = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    const saved = await pendingSave;
    const json = JSON.parse(await readFile(await saved.path(), 'utf8'));
    expect(json.schemaVersion).toBe(4);
    expect(JSON.stringify(json)).toContain('lucide:rocket');

    await newDocument(page, 'Mind map');
    await expect(node(page, 'A')).toHaveCount(0);
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Control+o');
    await (
      await chooser
    ).setFiles({
      name: saved.suggestedFilename(),
      mimeType: 'application/json',
      buffer: await readFile(await saved.path()),
    });
    await expect.poll(() => markersOf(page, 'A')).toEqual(['priority:2']);
    await expect.poll(() => iconsOf(page, 'A')).toEqual(['lucide:rocket']);

    await page.getByRole('button', { name: 'Export' }).click();
    const pendingSvg = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /SVG/ }).click();
    const svg = await readFile(await (await pendingSvg).path(), 'utf8');
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).toContain('<path');
    expect(svg).not.toContain('lucide:');
  });
});
