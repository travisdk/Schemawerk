// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { newDocument, openApp } from './helpers';

const TYPES = [
  'Mind map',
  'UML class diagram',
  'UML use case diagram',
  'UML state diagram',
  'UML activity diagram',
  'UML sequence diagram',
  'ER diagram',
  'Data flow diagram',
];

/** Siden selv må aldrig være rullet, og værktøjslinjen skal stå øverst. */
async function expectPageStill(page: Page) {
  expect(
    await page.evaluate(() => [window.scrollY, document.scrollingElement?.scrollTop ?? 0]),
  ).toEqual([0, 0]);
  expect((await page.getByRole('toolbar').boundingBox())?.y).toBeLessThan(80);
}

async function expectInsideWindow(page: Page, menu: Locator) {
  await expect(menu).toBeVisible();
  const size = page.viewportSize();
  await expect
    .poll(async () => {
      const box = await menu.boundingBox();
      if (!box || !size) return false;
      const fitsDown = box.y >= 0 && box.y + box.height <= size.height;
      return fitsDown && box.x >= 0 && box.x + box.width <= size.width;
    })
    .toBe(true);
}

test('den lange eksempelmenu ruller internt, og siden bliver stående', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await openApp(page);
  await page.getByRole('button', { name: 'Examples' }).click();
  const menu = page.getByRole('menu');
  await expectInsideWindow(page, menu);

  await menu.hover();
  await page.mouse.wheel(0, 4000);
  await page.mouse.wheel(0, 4000);
  const last = menu.getByRole('menuitem').last();
  await expect(last).toBeInViewport({ ratio: 1 });
  await expectPageStill(page);

  for (const key of ['PageDown', 'ArrowDown', 'End', 'PageUp', 'Home']) {
    await page.keyboard.press(key);
    await expectPageStill(page);
  }
});

test('alle menuer i værktøjslinjen holder sig inden for et lille vindue', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 500 });
  await openApp(page);
  for (const type of TYPES) {
    if (type !== 'Mind map') await newDocument(page, type);
    const buttons = page.getByRole('toolbar').locator('button[aria-haspopup]:enabled');
    for (let i = 0; i < (await buttons.count()); i++) {
      await buttons.nth(i).click();
      const panel = page.locator('.dmx-menu-list');
      await expectInsideWindow(page, panel);
      await panel.hover();
      await page.mouse.wheel(0, 2000);
      await expectPageStill(page);
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
    }
  }
});

test('højreklikmenuen ved vinduets kant ruller internt', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 320 });
  await openApp(page);
  await page.mouse.click(760, 300, { button: 'right' });
  const menu = page.getByRole('menu');
  await expectInsideWindow(page, menu);
  await menu.hover();
  await page.mouse.wheel(0, 2000);
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem').last()).toBeInViewport({ ratio: 1 });
  await expectPageStill(page);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`eksempelmenuen viser et billede af hvert eksempel (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page);
    await page.getByRole('button', { name: 'Examples' }).click();
    const items = page.getByRole('menu').getByRole('menuitem');
    await expect(items.first()).toBeVisible();
    for (const item of await items.all()) {
      const image = item.locator('img');
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      const src = decodeURIComponent((await image.getAttribute('src')) ?? '');
      // Baggrunden følger temaet.
      expect(src).toMatch(scheme === 'dark' ? /#(111318|16181c)/ : /#(f7f8fa|fbfaf7)/);
    }
  });
}
