// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { customerAndOrder, drawCustomerToOrder } from './er-fk-helpers';
import { firstLineEnds, zoomOf } from './er-line-helpers';
import { expectViewportSettled, node } from './helpers';

/** Højdeforskellen på linjens to ender i diagrammets pixels (0 = helt vandret). */
async function slope(page: Page) {
  const { source, target } = await firstLineEnds(page);
  return (target.y - source.y) / (await zoomOf(page));
}

async function setUp(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await customerAndOrder(page, ['id: int PK', 'customer_id: int FK', 'date: date']);
  await drawCustomerToOrder(page);
  await expectViewportSettled(page);
}

/** Trækker «Order» lodret med musen; `flow` er i diagrammets pixels (negativ = opad). */
async function dragOrder(page: Page, flow: number, options: { alt?: boolean } = {}) {
  const box = await node(page, 'Order').boundingBox();
  if (!box) throw new Error('mangler Order');
  const zoom = await zoomOf(page);
  const x = box.x + box.width / 2;
  const y = box.y + 14;
  await page.mouse.move(x, y);
  if (options.alt) await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(x, y + (flow * zoom) / 2, { steps: 4 });
  await page.mouse.move(x, y + flow * zoom, { steps: 4 });
  return async () => {
    await page.mouse.up();
    if (options.alt) await page.keyboard.up('Alt');
  };
}

test('en række låses på den anden ende, så linjen bliver vandret, med en hjælpelinje', async ({
  page,
}) => {
  await setUp(page);
  const before = await slope(page);
  expect(Math.abs(before)).toBeGreaterThan(10);
  const release = await dragOrder(page, -before - 3);
  await expect(page.getByTestId('snap-guide').first()).toBeVisible();
  await release();
  await expect(page.getByTestId('snap-guide')).toHaveCount(0);
  expect(Math.abs(await slope(page))).toBeLessThan(0.6);
});

test('Alt slår snappet fra: kun gitteret bliver tilbage', async ({ page }) => {
  await setUp(page);
  const before = await slope(page);
  const release = await dragOrder(page, -before - 3, { alt: true });
  await expect(page.getByTestId('snap-guide')).toHaveCount(0);
  await release();
  expect(Math.abs(await slope(page))).toBeGreaterThan(1);
});

test('piletasterne stopper på den lige position', async ({ page }) => {
  await setUp(page);
  const before = await slope(page);
  await node(page, 'Order').locator('.er-entity-header').click();
  const presses = Math.ceil(before / 8);
  expect(presses).toBeGreaterThan(1);
  for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowUp');
  await expectViewportSettled(page);
  expect(Math.abs(await slope(page))).toBeLessThan(0.6);
});
