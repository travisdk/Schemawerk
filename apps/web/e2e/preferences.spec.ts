// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { openApp, readAutosave, welcome } from './helpers';

test('sproget skiftes i Indstillinger og huskes; "systemets sprog" går tilbage', async ({
  page,
}) => {
  await page.goto('/');
  await welcome(page).getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog.getByLabel('Language')).toBeFocused();
  await dialog.getByLabel('Language').selectOption('da');
  await expect(dialog).toContainText('The new language is used when Schemawerk reloads.');
  await dialog.getByRole('button', { name: 'Save' }).click();

  // Siden indlæses igen på dansk.
  await expect(page.getByRole('heading', { name: 'Velkommen til Schemawerk' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'da');
  expect(await page.evaluate(() => localStorage.getItem('schemawerk.locale'))).toBe('da');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Velkommen til Schemawerk' })).toBeVisible();

  await page.getByRole('button', { name: 'Indstillinger' }).click();
  const da = page.getByRole('dialog', { name: 'Indstillinger' });
  await da.getByLabel('Sprog').selectOption('system');
  await da.getByRole('button', { name: 'Gem' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome to Schemawerk' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => localStorage.getItem('schemawerk.locale'))).toBeNull();
});

test('tema og tips: Ctrl+, åbner Indstillinger, og valget gælder straks og efter genstart', async ({
  page,
}) => {
  await openApp(page);
  await expect(page.locator('.dmx-hints')).toBeVisible();
  await page.keyboard.press('Control+,');
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog).toBeVisible();
  await dialog.getByText('Dark', { exact: true }).click();
  await dialog.getByLabel('Show tips at the bottom').uncheck();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.dmx-hints')).toHaveCount(0);

  // Annullér ændrer intet.
  await page.getByRole('button', { name: 'Settings' }).click();
  await dialog.getByText('Light', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // Autosave skrives til IndexedDB efter en kort forsinkelse; vent på det, før siden genindlæses.
  await expect.poll(() => readAutosave(page)).not.toBeNull();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Settings' }).click();
  await dialog.getByText('System', { exact: true }).click();
  await dialog.getByLabel('Show tips at the bottom').check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
  await expect(page.locator('.dmx-hints')).toBeVisible();
});
