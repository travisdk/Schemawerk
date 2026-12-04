// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { importOutline, openApp, SAMPLE, useFallbackFileApi } from './helpers';

/** Et stort mind map: så meget større end skærmen at minikortet vises automatisk. */
const BIG = `# Projekt\n${Array.from({ length: 40 }, (_, i) => `- Gren ${i}\n  - Blad ${i}\n`).join('')}`;

const minimap = (page: Page) => page.locator('.dmx-minimap');
const minimapButton = (page: Page) => page.getByRole('button', { name: 'Minimap', exact: true });

/** Elementets boks på skærmen; fejler tydeligt hvis elementet ikke vises. */
async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('elementet har ingen boks');
  return box;
}

/** Udsnittets skala og forskydning, læst fra React Flows viewport. */
async function viewport(page: Page): Promise<{ x: number; y: number; zoom: number }> {
  const transform = await page.locator('.react-flow__viewport').getAttribute('style');
  const match = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*scale\((-?[\d.]+)\)/.exec(
    transform ?? '',
  );
  if (!match) throw new Error(`ingen viewport i ${transform}`);
  return { x: Number(match[1]), y: Number(match[2]), zoom: Number(match[3]) };
}

/** Venter til udsnittet står stille (zoom- og panoreringsanimationer er færdige). */
async function settledViewport(page: Page) {
  let last = await viewport(page);
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const next = await viewport(page);
    if (Math.abs(next.zoom - last.zoom) < 1e-4 && Math.abs(next.x - last.x) < 0.5) return next;
    last = next;
  }
  return last;
}

/** Minikortet vises altid (ikke automatisk), så det ikke skjules mens testen panorerer. */
async function alwaysShowMinimap(page: Page) {
  await page.keyboard.press('Control+,');
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByText('Always', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(minimap(page)).toHaveCount(1);
}

/** Venter til udsnittet er flyttet mindst `min` px fra `from` (animationen er startet), og står derefter stille. */
async function movedFrom(page: Page, from: { x: number; y: number }, min: number) {
  await expect
    .poll(async () => {
      const now = await viewport(page);
      return Math.hypot(now.x - from.x, now.y - from.y);
    })
    .toBeGreaterThan(min);
  return settledViewport(page);
}

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
});

test('knappen i visningskontrollerne slår minikortet til og fra', async ({ page }) => {
  await expect(minimap(page)).toHaveCount(0);
  await minimapButton(page).click();
  await expect(minimap(page)).toHaveCount(1);
  await expect(minimapButton(page)).toHaveAttribute('aria-pressed', 'true');
  await minimapButton(page).click();
  await expect(minimap(page)).toHaveCount(0);
  await expect(minimapButton(page)).toHaveAttribute('aria-pressed', 'false');
});

test('Alt+M slår minikortet til og fra, og genvejen står i tastaturtippet', async ({ page }) => {
  await expect(page.locator('.dmx-hints')).toContainText('Alt+M');
  await page.keyboard.press('Alt+KeyM');
  await expect(minimap(page)).toHaveCount(1);
  await page.keyboard.press('Alt+KeyM');
  await expect(minimap(page)).toHaveCount(0);
});

test('automatisk: vises når diagrammet ikke er helt synligt, og skjules når det er', async ({
  page,
}) => {
  await importOutline(page, BIG);
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expect(minimap(page)).toHaveCount(0);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(minimap(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expect(minimap(page)).toHaveCount(0);
});

test('et klik i minikortet flytter udsnittet', async ({ page }) => {
  await importOutline(page, BIG);
  await alwaysShowMinimap(page);
  const box = await boxOf(minimap(page));
  const before = await settledViewport(page);
  await page.mouse.click(box.x + box.width * 0.85, box.y + box.height * 0.85);
  const after = await movedFrom(page, before, 20);
  expect(after.zoom).toBeCloseTo(before.zoom, 3);
});

test('træk i minikortet panorerer udsnittet', async ({ page }) => {
  await importOutline(page, BIG);
  await alwaysShowMinimap(page);
  const box = await boxOf(minimap(page));
  const before = await settledViewport(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 40, cy + 30, { steps: 8 });
  await page.mouse.up();
  const after = await movedFrom(page, before, 20);
  expect(after.zoom).toBeCloseTo(before.zoom, 3);
});

test('musehjulet over minikortet zoomer', async ({ page }) => {
  await importOutline(page, BIG);
  await alwaysShowMinimap(page);
  const box = await boxOf(minimap(page));
  const before = await viewport(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -200);
  await expect.poll(async () => (await viewport(page)).zoom).not.toBeCloseTo(before.zoom, 3);
});

test('minikortet ligger over zoomknapperne og overlapper dem ikke', async ({ page }) => {
  await page.keyboard.press('Alt+KeyM');
  const map = await boxOf(minimap(page));
  const controls = await boxOf(page.locator('.dmx-view-controls'));
  expect(map.y + map.height).toBeLessThanOrEqual(controls.y);
});

test('minikortet er ikke med i SVG-eksporten', async ({ page }) => {
  await importOutline(page, SAMPLE);
  await page.keyboard.press('Alt+KeyM');
  await expect(minimap(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Export' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  const path = await (await pending).path();
  const svg = (await readFile(path)).toString('utf8');
  expect(svg).toContain('>A1</text>');
  expect(svg).not.toMatch(/minimap/i);
});

test('valget i Indstillinger gælder og gemmes', async ({ page }) => {
  await page.keyboard.press('Control+,');
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByText('Always', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(minimap(page)).toHaveCount(1);
  const stored = await page.evaluate(() => localStorage.getItem('schemawerk.preferences'));
  expect(JSON.parse(stored ?? '{}').minimap).toBe('always');
});
