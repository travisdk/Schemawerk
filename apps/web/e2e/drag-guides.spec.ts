// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { zoomOf } from './er-line-helpers';
import { docState, expectViewportSettled, newDocument, openApp } from './helpers';

async function twoClasses(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await newDocument(page, 'UML class diagram');
  await page.getByRole('button', { name: 'New class' }).click();
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('[data-testid="diagram-node"]')).toHaveCount(2);
  await expectViewportSettled(page);
}

const boxes = async (page: Page) => {
  const all = page.locator('[data-testid="diagram-node"]');
  const first = await all.nth(0).boundingBox();
  const second = await all.nth(1).boundingBox();
  if (!first || !second) throw new Error('mangler klasserne');
  return { first, second };
};

/** Trækker den anden klasse lodret, indtil den ligger `offset` (diagrammets pixels) fra den førstes top. */
async function dragSecond(page: Page, offset: number, alt = false) {
  const { first, second } = await boxes(page);
  const x = second.x + second.width / 2;
  const y = second.y + 12;
  await page.mouse.move(x, y);
  if (alt) await page.keyboard.down('Alt');
  await page.mouse.down();
  const targetTop = first.y + offset * (await zoomOf(page));
  await page.mouse.move(x, y + (targetTop - second.y) / 2, { steps: 4 });
  await page.mouse.move(x, y + (targetTop - second.y), { steps: 4 });
  return async () => {
    await page.mouse.up();
    if (alt) await page.keyboard.up('Alt');
  };
}

test('en klasse snapper til en andens top, med en hjælpelinje, og slippes præcist', async ({
  page,
}) => {
  await twoClasses(page);
  const release = await dragSecond(page, 8.5);
  await expect(page.getByTestId('snap-guide').first()).toBeVisible();
  await release();
  await expect(page.getByTestId('snap-guide')).toHaveCount(0);
  const { first, second } = await boxes(page);
  expect(Math.abs(second.y - first.y)).toBeLessThan(0.6);
});

test('Alt slår hjælpelinjerne fra, og gitteret på 8 px bevares', async ({ page }) => {
  await twoClasses(page);
  const release = await dragSecond(page, 8.5, true);
  await expect(page.getByTestId('snap-guide')).toHaveCount(0);
  await release();
  const { first, second } = await boxes(page);
  expect(Math.abs(second.y - first.y)).toBeGreaterThan(0.6);
  const { nodes } = await docState(page);
  for (const n of nodes) {
    expect(Math.abs(Number(n.data.x) % 8)).toBe(0);
    expect(Math.abs(Number(n.data.y) % 8)).toBe(0);
  }
});
