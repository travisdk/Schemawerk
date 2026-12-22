// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openApp, useFallbackFileApi } from './helpers';

const project = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../packages/code-sync/fixtures/focus-cqrs',
);

const DOMAIN = ['Customer', 'Entity<TId>', 'Money', 'Order', 'OrderLine', 'OrderStatus'];

const names = (page: Page) =>
  page.evaluate(() =>
    (window.schemawerk?.store.getState().doc.nodes ?? []).map((n) => n.text).sort(),
  );

const club = join(project, '../focus-clean');

async function openAndChoose(page: Page, folder = project) {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import code as a diagram' });
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choose folder…' }).click();
  await (await chooser).setFiles(folder);
  await expect(dialog.getByTestId('code-more')).toBeVisible();
  return dialog;
}

/** Folder «More options» ud (den er åben på forhånd, når noget i den er i brug). */
async function moreOptions(dialog: Locator) {
  const more = dialog.getByTestId('code-more');
  if ((await more.getAttribute('open')) === null) await more.locator('summary').click();
  await expect(dialog.getByTestId('code-tree')).toBeVisible();
}

async function openDomain(page: Page, folder = project) {
  const dialog = await openAndChoose(page, folder);
  await moreOptions(dialog);
  await dialog.getByLabel('Domain model').check();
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

const DATA = ['Customer', 'Entity<TId>', 'Money', 'Order', 'OrderLine', 'OrderStatus'];

test('datamodellen er forvalgt med en DbContext, og resten er foldet sammen', async ({ page }) => {
  const dialog = await openAndChoose(page);
  await expect(dialog.getByLabel('Data model (EF Core)')).toBeChecked();
  await expect(dialog.getByTestId('code-more')).not.toHaveAttribute('open');
  await expect(dialog.getByLabel('Domain model')).toBeHidden();
  await expect(dialog.getByTestId('code-tree')).toBeHidden();
  await expect(dialog.getByTestId('code-roles')).toBeHidden();
  await runImport(page);
  await expect.poll(() => names(page)).toEqual(DATA);
});

test('uden en DbContext bruges domænemodellen, og dialogen siger det', async ({ page }) => {
  const dialog = await openAndChoose(page, join(project, '../focus-plain'));
  await expect(dialog).toContainText('No EF Core model was found, so the domain model is used.');
  await expect(dialog.getByLabel('Data model (EF Core)')).toHaveCount(0);
  await expect(dialog.getByTestId('code-more')).not.toHaveAttribute('open');
  await runImport(page);
  await expect.poll(() => names(page)).toEqual(['Author', 'Book', 'Genre', 'LoanRequest']);
});

test('domænemodellen vælges under «More options», huskes, og grupper kan tilvælges', async ({
  page,
}) => {
  const dialog = await openDomain(page);
  await expect(dialog.getByTestId('code-roles')).toContainText('Handlers (4)');
  await runImport(page);
  await expect.poll(() => names(page)).toEqual(DOMAIN);

  await openAndChoose(page);
  await expect(page.getByRole('dialog').getByLabel('Domain model')).toBeChecked();
  await expect(page.getByRole('dialog').getByTestId('code-more')).toHaveAttribute('open');
  await page.getByRole('dialog').getByLabel('DTOs and view models (2)').check();
  await runImport(page);
  await expect.poll(() => names(page)).toContain('OrderDto');
});

test('repositories og domænetjenester er grupper med antal, der kan tilvælges', async ({
  page,
}) => {
  const dialog = await openDomain(page);
  await dialog.getByLabel('Repositories and unit of work (2)').check();
  await dialog.getByLabel('Domain services (…Service) (1)').check();
  await runImport(page);
  await expect
    .poll(() => names(page))
    .toEqual([...DOMAIN, 'IOrderRepository', 'OrderStore', 'PriceCalculator'].sort());
});

test('udvalgte projekter og alt', async ({ page }) => {
  let dialog = await openAndChoose(page);
  await moreOptions(dialog);
  await dialog.getByLabel('One or more projects').check();
  for (const name of ['Api', 'Checks', 'Domain', 'Infrastructure'])
    await dialog
      .getByRole('group', { name: 'Projects', exact: true })
      .getByLabel(`Shop.${name}`)
      .uncheck();
  await runImport(page);
  await expect.poll(() => names(page)).toEqual(['IClock']);

  dialog = await openAndChoose(page);
  await moreOptions(dialog);
  await dialog.getByLabel('Everything').check();
  await runImport(page);
  await expect.poll(() => names(page)).toContain('OrderTests');
});

test('et navnerum fravælges i træet, og valget huskes til næste import', async ({ page }) => {
  let dialog = await openDomain(page);
  await dialog.getByLabel('Shop.Domain/Entities').uncheck();
  await expect(dialog.getByTestId('code-count')).toContainText('3 of');
  await runImport(page);
  // Uden Customer vises CustomerId igen som en type.
  const rest = ['CustomerId', 'Entity<TId>', 'Money'];
  await expect.poll(() => names(page)).toEqual(rest);

  dialog = await openAndChoose(page);
  await expect(dialog.getByLabel('Shop.Domain/Entities')).not.toBeChecked();
});

test('kun typerne tæt på en startklasse', async ({ page }) => {
  const dialog = await openAndChoose(page);
  await moreOptions(dialog);
  await dialog.getByLabel('Start classes').fill('OrderLine');
  await expect(dialog.getByTestId('code-count')).toContainText('3 of');
  await runImport(page);
  await expect.poll(() => names(page)).toEqual(['Entity<TId>', 'Order', 'OrderLine']);
});

test('nedarvede medlemmer foldes ind efter valg, og valget huskes', async ({ page }) => {
  const attributes = (name: string) =>
    page.evaluate(
      (text) =>
        window.schemawerk?.store.getState().doc.nodes.find((n) => n.text === text)?.data.attributes,
      name,
    );

  await openAndChoose(page);
  await runImport(page);
  await expect.poll(() => names(page)).toContain('Entity<TId>');
  expect(await attributes('Customer')).toEqual(['+ Name: string']);

  let dialog = await openAndChoose(page);
  await dialog.getByLabel('Fold inherited members into the classes').check();
  await runImport(page);
  await expect.poll(() => names(page)).not.toContain('Entity<TId>');
  expect(await attributes('Customer')).toContain('+ Id: CustomerId');

  dialog = await openAndChoose(page);
  await expect(dialog.getByLabel('Fold inherited members into the classes')).toBeChecked();
});

test('valgene forklares, og hjælpen er foldet sammen til den åbnes', async ({ page }) => {
  const dialog = await openAndChoose(page);
  await expect(dialog).toContainText('What should the diagram show?');
  await moreOptions(dialog);
  await expect(dialog.getByLabel('Domain model')).toHaveAccessibleDescription(
    /What is the system about\?/,
  );
  await expect(dialog.getByLabel('Data model (EF Core)')).toHaveAccessibleDescription(
    /What gets saved\?/,
  );
  await expect(dialog.getByLabel('Class diagram')).toBeChecked();
  await expect(dialog.getByLabel('Database (ER diagram)')).toHaveAccessibleDescription(
    /Tables, columns, keys and indexes/,
  );

  const help = dialog.getByTestId('code-help');
  const inheritance = help.getByText('Inheritance: arrows between classes.', { exact: false });
  await expect(inheritance).toBeHidden();
  await help.getByText('Which one should I choose?').click();
  await expect(inheritance).toBeVisible();
  await expect(help).toContainText('Data model (EF Core). What gets saved?');
  await expect(help).toContainText('domain events');
});

test('domænehændelser er udeladt, og kan tilvælges med antal', async ({ page }) => {
  const dialog = await openAndChoose(page, club);
  await moreOptions(dialog);
  await expect(dialog.getByTestId('code-roles')).toContainText('Domain events (5)');
  await dialog.getByLabel('Domain events (5)').check();
  await runImport(page);
  await expect
    .poll(() => names(page))
    .toEqual(
      expect.arrayContaining(['DomainEvent', 'IDomainEvent', 'MemberSuspended', 'ConcertEvent']),
    );
});
