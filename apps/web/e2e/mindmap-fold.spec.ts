// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { expectOutline, importOutline, node, openApp, useFallbackFileApi } from './helpers';

const OUTLINE = '# P\n- A\n  - A1\n    - X\n  - A2\n- B\n';

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
  await importOutline(page, OUTLINE);
});

test('fold-handlingen hedder «Collapse» eller «Expand» efter grenens tilstand', async ({
  page,
}) => {
  await node(page, 'A').click();
  const button = page.getByRole('toolbar').getByRole('button', { name: /^Collapse/ });
  await expect(button).toBeVisible();
  await node(page, 'A').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: /^Collapse/ })).toBeVisible();
  await page.getByRole('menuitem', { name: /^Collapse/ }).click();

  await expect(page.getByRole('toolbar').getByRole('button', { name: /^Expand/ })).toBeVisible();
  await expect(page.getByRole('toolbar').getByRole('button', { name: /^Collapse/ })).toHaveCount(0);
  await node(page, 'A').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: /^Expand/ })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('en foldet gren viser «+N» ved enden, og et klik folder den ud', async ({ page }) => {
  await node(page, 'A').click();
  await page.keyboard.press('Space');
  const badge = node(page, 'A').locator('.mm-badge');
  await expect(badge).toHaveText('+2');
  await expect(badge).toHaveAttribute('aria-label', '2 subtopics hidden (3 in total)');
  await expect(badge).toHaveAttribute('title', '2 subtopics hidden (3 in total)');
  // Mærkaten er en dæmpet kontur uden fyld, så den ikke ligner en prioritet.
  const fill = await badge.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(fill).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  await badge.click();
  await expect(node(page, 'A').locator('.mm-badge')).toHaveCount(0);
  await expect(node(page, 'A1')).toBeVisible();
  await expectOutline(page, '# P\n- A\n  - A1\n    - X\n  - A2\n- B\n');
});

async function exportAs(page: Page, format: 'SVG' | 'PNG') {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: new RegExp(format) }).click();
  return readFile(await (await pending).path());
}

test('mærkaten «+N» står i PNG-eksporten, dér hvor SVG-eksporten tegner den', async ({ page }) => {
  await node(page, 'A').click();
  await page.keyboard.press('Space');
  const svg = (await exportAs(page, 'SVG')).toString('utf8');
  const box = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg)?.slice(1).map(Number);
  const badge =
    /<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="18" rx="9" fill="none"/.exec(svg);
  expect(box && badge, 'SVG-eksporten har mærkaten').toBeTruthy();
  const [vx = 0, vy = 0] = box ?? [];
  const [x = 0, y = 0, width = 0] = (badge ?? []).slice(1).map(Number);
  const png = (await exportAs(page, 'PNG')).toString('base64');

  const pixels = await page.evaluate(
    async ({ data, at }) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${data}`)).blob(),
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('intet lærred');
      context.drawImage(bitmap, 0, 0);
      const scale = bitmap.width / at.viewWidth;
      const read = (px: number, py: number) =>
        Array.from(
          context.getImageData(
            Math.round((px - at.vx) * scale),
            Math.round((py - at.vy) * scale),
            1,
            1,
          ).data,
        );
      // Midt på mærkatens øverste kant (stregen) og et stykke over den (baggrunden).
      return { edge: read(at.x + at.width / 2, at.y), above: read(at.x + at.width / 2, at.y - 5) };
    },
    { data: png, at: { x, y, width, vx, vy, viewWidth: box?.[2] ?? 1 } },
  );
  expect(pixels.edge).not.toEqual(pixels.above);
});
