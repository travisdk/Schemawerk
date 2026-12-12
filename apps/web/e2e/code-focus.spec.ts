// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { openApp, useFallbackFileApi } from './helpers';

const project = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../packages/code/fixtures/focus-cqrs',
);

const DOMAIN = [
  'Customer',
  'CustomerId',
  'Entity<TId>',
  'IOrderRepository',
  'Money',
  'Order',
  'OrderLine',
  'OrderStatus',
];

const names = (page: Page) =>
  page.evaluate(() =>
    (window.schemawerk?.store.getState().doc.nodes ?? []).map((n) => n.text).sort(),
  );

async function openAndChoose(page: Page) {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import code as a diagram' });
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choose folder…' }).click();
  await (await chooser).setFiles(project);
  await expect(dialog.getByTestId('code-tree')).toBeVisible();
  return dialog;
}

async function runImport(page: Page) {
  await page.getByRole('dialog').getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
});

test('domænemodellen er forvalgt, og udeladte grupper kan tilvælges', async ({ page }) => {
  const dialog = await openAndChoose(page);
  await expect(dialog.getByLabel('Domain model')).toBeChecked();
  await expect(dialog.getByTestId('code-roles')).toContainText('Handlers (4)');
  await runImport(page);
  await expect.poll(() => names(page)).toEqual(DOMAIN);

  await openAndChoose(page);
  await page.getByRole('dialog').getByLabel('DTOs and view models (2)').check();
  await runImport(page);
  await expect.poll(() => names(page)).toContain('OrderDto');
});

test('kun EF Core, udvalgte projekter og alt', async ({ page }) => {
  let dialog = await openAndChoose(page);
  await dialog.getByLabel('EF Core entities only').check();
  await runImport(page);
  await expect
    .poll(() => names(page))
    .toEqual(['Customer', 'Money', 'Order', 'OrderLine', 'OrderStatus']);

  dialog = await openAndChoose(page);
  await dialog.getByLabel('One or more projects').check();
  for (const name of ['Api', 'Checks', 'Domain', 'Infrastructure'])
    await dialog
      .getByRole('group', { name: 'Projects', exact: true })
      .getByLabel(`Shop.${name}`)
      .uncheck();
  await runImport(page);
  await expect.poll(() => names(page)).toEqual(['IClock']);

  dialog = await openAndChoose(page);
  await dialog.getByLabel('Everything').check();
  await runImport(page);
  await expect.poll(() => names(page)).toContain('OrderTests');
});

test('et navnerum fravælges i træet, og valget huskes til næste import', async ({ page }) => {
  let dialog = await openAndChoose(page);
  await dialog.getByLabel('Shop.Domain/Entities').uncheck();
  await expect(dialog.getByTestId('code-count')).toContainText('4 of');
  await runImport(page);
  const rest = ['CustomerId', 'Entity<TId>', 'IOrderRepository', 'Money'];
  await expect.poll(() => names(page)).toEqual(rest);

  dialog = await openAndChoose(page);
  await expect(dialog.getByLabel('Shop.Domain/Entities')).not.toBeChecked();
});

test('kun typerne tæt på en startklasse', async ({ page }) => {
  const dialog = await openAndChoose(page);
  await dialog.getByLabel('Start classes').fill('OrderLine');
  await expect(dialog.getByTestId('code-count')).toContainText('3 of');
  await runImport(page);
  await expect.poll(() => names(page)).toEqual(['Entity<TId>', 'Order', 'OrderLine']);
});
