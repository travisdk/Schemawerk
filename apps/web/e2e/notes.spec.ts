// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { node, openApp } from './helpers';

test('en note redigeres fra højreklikmenuen, markeres på emnet og fortrydes', async ({ page }) => {
  await openApp(page);
  await node(page, 'Central idea').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Note…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Note' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox').fill('Første linje\nAnden linje');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);

  const marker = node(page, 'Central idea').locator('.mm-note');
  await expect(marker).toBeVisible();
  await expect(marker).toHaveAttribute('title', 'Første linje\nAnden linje');

  await page.keyboard.press('Control+z');
  await expect(node(page, 'Central idea').locator('.mm-note')).toHaveCount(0);
});

test('en tom note fjerner noten', async ({ page }) => {
  await openApp(page);
  await node(page, 'Central idea').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Note…' }).click();
  await page.getByRole('dialog', { name: 'Note' }).getByRole('textbox').fill('Tekst');
  await page.getByRole('dialog', { name: 'Note' }).getByRole('button', { name: 'Save' }).click();
  await expect(node(page, 'Central idea').locator('.mm-note')).toBeVisible();

  await node(page, 'Central idea').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Note…' }).click();
  await page.getByRole('dialog', { name: 'Note' }).getByRole('textbox').fill('');
  await page.getByRole('dialog', { name: 'Note' }).getByRole('button', { name: 'Save' }).click();
  await expect(node(page, 'Central idea').locator('.mm-note')).toHaveCount(0);
});
