// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { expectOutline, importOutline, node, openApp } from './helpers';

const OUTLINE = '# P\n- A\n  - A1\n    - X\n  - A2\n- B\n';

test.beforeEach(async ({ page }) => {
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
