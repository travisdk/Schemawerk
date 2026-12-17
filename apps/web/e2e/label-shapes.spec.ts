// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  docState,
  expectViewportSettled,
  newDocument,
  node,
  openApp,
  useFallbackFileApi,
} from './helpers';

const TEXT = 'ordrebekræftelse';

/** Strømmen fra cirklen «System» til «Kunde» med et navn på. */
async function namedFlow(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await newDocument(page, 'Data flow diagram');
  await expect(node(page, 'System')).toBeVisible();
  await page.getByRole('button', { name: 'New external entity', exact: true }).click();
  await page.locator('.dfd-input').fill('Kunde');
  await page.keyboard.press('Enter');
  await expectViewportSettled(page);
  const from = await node(page, 'System').boundingBox();
  const to = await node(page, 'Kunde').boundingBox();
  if (!from || !to) throw new Error('mangler boks');
  await node(page, 'System').hover();
  await node(page, 'System').locator('.dmx-connector-right').hover();
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  const flow = (await docState(page)).edges[0]?.id ?? '';
  await page.locator(`[data-relation-id="${flow}"] .uml-hit`).dblclick({ force: true });
  await page.getByRole('textbox', { name: 'Data' }).fill(TEXT);
  await page.keyboard.press('Enter');
  await expectViewportSettled(page);
}

/** Flytter «Kunde» med piletasterne til positionen (x, y) i diagrammets enheder. */
async function moveKunde(page: Page, x: number, y: number) {
  const position = async () => {
    const data = (await docState(page)).nodes[1]?.data as { x: number; y: number };
    return { x: data.x, y: data.y };
  };
  await node(page, 'Kunde').click();
  for (const [axis, goal, back, forward] of [
    ['x', x, 'ArrowLeft', 'ArrowRight'],
    ['y', y, 'ArrowUp', 'ArrowDown'],
  ] as const) {
    let at = (await position())[axis];
    while (at !== goal) {
      await page.keyboard.press(at > goal ? back : forward);
      const next = (await position())[axis];
      expect(Math.abs(goal - next)).toBeLessThan(Math.abs(goal - at));
      at = next;
    }
  }
  await page.keyboard.press('Escape');
  await expectViewportSettled(page);
}

/** Afstanden fra cirklens centrum til tekstens nærmeste punkt, i forhold til radius. */
async function clearance(page: Page) {
  const circle = await node(page, 'System').boundingBox();
  const label = await page.locator('.uml-label', { hasText: TEXT }).boundingBox();
  if (!circle || !label) throw new Error('mangler boks');
  const radius = circle.width / 2;
  const [cx, cy] = [circle.x + radius, circle.y + radius];
  const dx = Math.max(label.x - cx, 0, cx - (label.x + label.width));
  const dy = Math.max(label.y - cy, 0, cy - (label.y + label.height));
  return Math.hypot(dx, dy) - radius;
}

// Placeringer hvor den eneste plads nær linjens start er inden for cirklens firkant.
const CASES = [
  { lines: 'Right angles', x: -248, y: 32 },
  { lines: 'Straight', x: 72, y: -88 },
] as const;

for (const { lines, x, y } of CASES) {
  test(`teksten på en strøm fra en cirkel ligger uden for cirklen (${lines})`, async ({ page }) => {
    await namedFlow(page);
    await page.getByRole('button', { name: /^Lines: / }).click();
    await page.getByRole('menuitemradio', { name: lines }).click();
    await moveKunde(page, x, y);
    expect(await clearance(page)).toBeGreaterThanOrEqual(0);
  });
}

test('teksten tegnes oven på elementerne, på lærredet og i SVG-eksporten', async ({ page }) => {
  await useFallbackFileApi(page);
  await namedFlow(page);
  const above = await page.evaluate((text) => {
    const label = [...document.querySelectorAll('.uml-label')].find((l) => l.textContent === text);
    const nodes = [...document.querySelectorAll('.react-flow__node')];
    return (
      !!label &&
      nodes.every((n) => n.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING)
    );
  }, TEXT);
  expect(above).toBe(true);

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Export levels' });
  await dialog.getByRole('radio', { name: 'This level' }).check();
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  const svg = await readFile((await (await pending).path()) ?? '', 'utf8');
  expect(svg.indexOf(`>${TEXT}</text>`)).toBeGreaterThan(svg.lastIndexOf('data-node='));
});
