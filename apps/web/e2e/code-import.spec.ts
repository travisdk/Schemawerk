// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { node, openApp, useFallbackFileApi } from './helpers';

const diagramType = (page: Page) =>
  page.evaluate(() => window.schemawerk?.store.getState().doc.diagramType);

const fixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'packages',
  'code',
  'fixtures',
);

async function openCodeDialog(page: Page) {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  return page.getByRole('dialog', { name: 'Import code as a diagram' });
}

async function chooseFolder(page: Page, folder: string) {
  const dialog = page.getByRole('dialog');
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choose folder…' }).click();
  await (await chooser).setFiles(join(fixtures, folder));
  await expect(dialog.getByTestId('code-summary')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
});

test('importerer en C#-mappe som klassediagram og viser advarslerne samlet bagefter', async ({
  page,
}) => {
  const dialog = await openCodeDialog(page);
  await chooseFolder(page, 'csharp');
  await expect(dialog.getByTestId('code-summary')).toContainText('2 C# file(s) and 0 TypeScript');
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog.getByTestId('code-warnings')).toContainText('Broken.cs');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(node(page, 'Item')).toBeAttached();
  await expect(node(page, 'Book')).toBeAttached();
  expect(await diagramType(page)).toBe('uml-class');
});

test('importerer TypeScript, og de private medlemmer kan vælges til', async ({ page }) => {
  const dialog = await openCodeDialog(page);
  await chooseFolder(page, 'typescript');
  await dialog.getByLabel('Include private members').check();
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(node(page, 'Repository<T>')).toBeAttached();
  const attributes = await page.evaluate(
    () =>
      window.schemawerk?.store.getState().doc.nodes.find((n) => n.text === 'Repository<T>')?.data
        .attributes ?? [],
  );
  expect(JSON.stringify(attributes)).toContain('items');
});

test('EF Core: ER-diagram kan vælges når mappen har en DbContext', async ({ page }) => {
  const dialog = await openCodeDialog(page);
  await chooseFolder(page, 'efcore');
  await dialog.getByLabel('ER diagram (EF Core, C# with a DbContext)').check();
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(node(page, 'Customers')).toBeAttached();
  await expect(node(page, 'OrderLines')).toBeAttached();
  expect(await diagramType(page)).toBe('er');
});

test('ER-valget er slået fra uden DbContext', async ({ page }) => {
  const dialog = await openCodeDialog(page);
  await chooseFolder(page, 'typescript');
  await expect(dialog.getByLabel('ER diagram (EF Core, C# with a DbContext)')).toBeDisabled();
});
