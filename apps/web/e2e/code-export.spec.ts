// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { openApp, useFallbackFileApi } from './helpers';

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page, 'UML class diagram');
});

test('eksport af et klassediagram som C#: forhåndsvisning og zip-download', async ({ page }) => {
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Export code' });
  await expect(dialog.getByRole('combobox').first()).toHaveValue('csharp-classes');
  await expect(dialog.getByTestId('code-preview')).toContainText('public class');
  await dialog.getByRole('combobox').nth(0).selectOption('typescript-classes');
  await expect(dialog.getByTestId('code-preview')).toContainText('export');

  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download as zip' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/\.zip$/);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
});
