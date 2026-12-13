// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Command } from '@schemawerk/core';
import { connect, docState, node, openApp, useFallbackFileApi, welcome } from './helpers';

/**
 * «Opdater fra kode» fra ende til anden: import, egne ændringer i diagrammet, en ny udgave af
 * koden, ændringslisten, det opdaterede diagram og fortryd.
 */

const dialogOf = (page: Page) => page.getByRole('dialog');

async function chooseCode(page: Page, folder: string) {
  const chooser = page.waitForEvent('filechooser');
  await dialogOf(page).getByRole('button', { name: 'Choose folder…' }).click();
  await (await chooser).setFiles(folder);
}

async function importCode(page: Page, folder: string, kind: 'class' | 'er') {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  await chooseCode(page, folder);
  if (kind === 'er') await dialogOf(page).getByLabel('Database (ER diagram)').check();
  await dialogOf(page).getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialogOf(page)).toHaveCount(0);
}

async function openUpdate(page: Page) {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: 'Update from code…' }).click();
}

async function showChanges(page: Page) {
  await dialogOf(page).getByRole('button', { name: 'Show changes' }).click();
  await expect(
    dialogOf(page).getByText(/compared with the code|matches the code|changes to the diagram/),
  ).toBeVisible();
}

const changeLines = (page: Page) =>
  dialogOf(page).getByTestId('code-changes').getByRole('listitem');

async function applyUpdate(page: Page) {
  await dialogOf(page).getByRole('button', { name: 'Update diagram' }).click();
  await expect(dialogOf(page)).toHaveCount(0);
}

async function drag(page: Page, text: string, dx: number, dy: number) {
  const box = await node(page, text).boundingBox();
  if (!box) throw new Error(`no box for ${text}`);
  const before = await position(page, text);
  await page.mouse.move(box.x + box.width / 2, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + 10 + dy, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => position(page, text)).not.toEqual(before);
}

async function position(page: Page, text: string) {
  const found = (await docState(page)).nodes.find((n) => n.text === text);
  if (!found) throw new Error(`no element ${text}`);
  return { id: found.id, x: found.data.x, y: found.data.y };
}

/** Der er ingen farvevælger til ER og klasser; en farve fra filen sættes som en kommando. */
function colour(page: Page, id: string) {
  return page.evaluate((elementId) => {
    const api = window.schemawerk;
    if (!api) throw new Error('Editor-API mangler');
    const styled = (color: string | null): Command => ({
      label: 'colour',
      apply: (doc) => ({
        doc: { ...doc, styles: color ? { ...doc.styles, [elementId]: { color } } : {} },
        inverse: styled(color ? null : 'red'),
      }),
    });
    api.store.getState().dispatch({ command: styled('red') });
  }, id);
}

/**
 * Elementer der dækker en del af et af de nævnte, målt på diagrammets layout (lærredet tegner kun
 * det synlige, så DOM'en har ikke nødvendigvis alle).
 */
function overlapping(page: Page, names: readonly string[]) {
  return page.evaluate((wanted) => {
    const state = window.schemawerk?.store.getState();
    if (!state) throw new Error('Editor-API mangler');
    const layout = state.type.layout(state.doc);
    const boxes = state.doc.nodes.map((n) => {
      const box = layout.nodes.get(n.id);
      if (!box) throw new Error(`no layout for ${n.text}`);
      return { name: n.text, x: box.x, y: box.y, w: box.width, h: box.height };
    });
    return boxes
      .filter((a) => wanted.includes(a.name))
      .flatMap((a) =>
        boxes
          .filter((b) => b !== a)
          .filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
          .map((b) => `${a.name}/${b.name}`),
      );
  }, names);
}

/** Venter til elementet er i dokumentet. */
async function expectElement(page: Page, name: string) {
  await expect.poll(async () => (await docState(page)).nodes.map((n) => n.text)).toContain(name);
}

function writer(folder: string) {
  return (code: string) => {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'Model.cs'), code);
    // Uden en projektfil gætter importen på nullable og viser en advarsel.
    writeFileSync(join(folder, 'Shop.csproj'), '<Project Sdk="Microsoft.NET.Sdk" />');
  };
}

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
});

const er = (customer: string, rest: string, sets: string) =>
  `public class Customer { public int Id {get;set;} public string Name {get;set;} ${customer} }
public class Order { public int Id {get;set;} public Customer Buyer {get;set;} public int Total {get;set;} }
${rest}
public class Db : DbContext { public DbSet<Customer> Customers {get;set;} public DbSet<Order> Orders {get;set;} ${sets} }`;
const TAG =
  '{ public int Id {get;set;} public string Label {get;set;} public int Weight {get;set;} }';

test('ER: ændringslisten stemmer, egne ændringer bevares, og fortryd er ét trin', async ({
  page,
}, testInfo) => {
  const folder = testInfo.outputPath('Shop');
  const write = writer(folder);
  write(
    er(
      'public int Age {get;set;} public string Phone {get;set;}',
      `public class Tag ${TAG}`,
      'public DbSet<Tag> Tags {get;set;}',
    ),
  );
  await openApp(page);
  await importCode(page, folder, 'er');
  await expect(node(page, 'Tags')).toBeAttached();

  await drag(page, 'Customers', -60, 90);
  await drag(page, 'Tags', 90, 60);
  await node(page, 'Customers').dblclick();
  const form = page.getByRole('group', { name: 'Entity' });
  const nameLine = form.getByRole('textbox').nth(2);
  await expect(nameLine).toHaveValue(/^Name/);
  await nameLine.fill(`${await nameLine.inputValue()} -- Fakturanavn`);
  await page.keyboard.press('Control+Enter');
  await expect(form).toHaveCount(0);
  const tag = await position(page, 'Tags');
  await colour(page, tag.id);
  const customer = await position(page, 'Customers');
  const before = await docState(page);
  expect(before.styles[tag.id]).toEqual({ color: 'red' });

  write(
    er(
      'public long Age {get;set;} public int Points {get;set;}',
      `public class Marker ${TAG}
public class Coupon { public int Id {get;set;} public string Code {get;set;} public Order Order {get;set;} }`,
      'public DbSet<Marker> Markers {get;set;} public DbSet<Coupon> Coupons {get;set;}',
    ),
  );
  await openUpdate(page);
  await chooseCode(page, folder);
  await showChanges(page);
  await expect(changeLines(page)).toHaveText([
    'Changed column Customers.Age (type int → bigint)',
    'Removed column Customers.Phone',
    'Added column Customers.Points',
    'Renamed table Markers (was Tags)',
    'Added table Coupons',
    'Added relation Coupons → Orders',
  ]);
  await applyUpdate(page);
  await expectElement(page, 'Coupons');

  expect(await position(page, 'Customers')).toEqual(customer);
  expect(await position(page, 'Markers')).toEqual(tag);
  const after = await docState(page);
  expect(after.styles).toEqual(before.styles);
  expect(JSON.stringify(after.nodes)).toContain('Fakturanavn');
  expect(await overlapping(page, ['Coupons'])).toEqual([]);

  await openUpdate(page);
  await chooseCode(page, folder);
  await showChanges(page);
  await expect(dialogOf(page)).toContainText('The diagram matches the code.');
  await dialogOf(page).getByRole('button', { name: 'Close' }).click();
  await expect(dialogOf(page)).toHaveCount(0);

  await page.getByTestId('canvas').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(() => docState(page)).toEqual(before);
});

const classes = (customer: string, rest: string) =>
  `namespace Shop.Domain;
public class Customer { public int Id {get;set;} public string Name {get;set;} ${customer} }
public class Order { public int Id {get;set;} public Customer Buyer {get;set;} public int Total {get;set;} }
${rest}`;

test('klasser: ændringslisten stemmer, egne ændringer bevares, og fortryd er ét trin', async ({
  page,
}, testInfo) => {
  const folder = testInfo.outputPath('Shop');
  const write = writer(folder);
  write(
    classes('public int Age {get;set;} public string Phone {get;set;}', `public class Tag ${TAG}`),
  );
  await openApp(page);
  await importCode(page, folder, 'class');
  await expect(node(page, 'Tag')).toBeAttached();

  await drag(page, 'Customer', -60, 90);
  await drag(page, 'Tag', 90, 60);
  await page.getByRole('button', { name: 'New note' }).click();
  await page.getByRole('textbox', { name: 'Note' }).fill('Husk samtykke');
  await page.keyboard.press('Control+Enter');
  await connect(page, 'Husk samtykke', 'Customer', 'left');
  const tag = await position(page, 'Tag');
  await colour(page, tag.id);
  const customer = await position(page, 'Customer');
  const note = await position(page, 'Husk samtykke');
  const before = await docState(page);
  expect(before.styles[tag.id]).toEqual({ color: 'red' });

  write(
    classes(
      'public long Age {get;set;} public int Points {get;set;}',
      `public class Marker ${TAG}
public class Coupon { public string Code {get;set;} public Order Order {get;set;} }`,
    ),
  );
  await openUpdate(page);
  await chooseCode(page, folder);
  await showChanges(page);
  await expect(changeLines(page)).toHaveText([
    'Changed member Customer.Age (+ Age: int → + Age: long)',
    'Removed member Customer.Phone',
    'Added member Customer.Points',
    'Renamed class Marker (was Tag)',
    'Added class Coupon',
    'Added relation Coupon → Order',
  ]);
  await applyUpdate(page);
  await expectElement(page, 'Coupon');

  expect(await position(page, 'Customer')).toEqual(customer);
  expect(await position(page, 'Marker')).toEqual(tag);
  expect(await position(page, 'Husk samtykke')).toEqual(note);
  const after = await docState(page);
  expect(after.styles).toEqual(before.styles);
  expect(after.edges.filter((e) => e.type === 'uml.note-link')).toHaveLength(1);
  expect(await overlapping(page, ['Coupon'])).toEqual([]);

  await page.getByTestId('canvas').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(() => docState(page)).toEqual(before);
});

test('eksemplet: fra velkomstskærmen til version 2 af koden uden egne filer', async ({ page }) => {
  await page.goto('/');
  await welcome(page).locator('[data-example="er:code-shop"]').click();
  await expect(node(page, 'Products')).toBeAttached();
  const before = await docState(page);
  const customers = await position(page, 'Customers');

  await openUpdate(page);
  await dialogOf(page).getByRole('button', { name: 'Use version 2 of the example' }).click();
  await showChanges(page);
  await expect(changeLines(page)).toHaveText([
    'Added table Categories',
    'Removed column Customers.Phone',
    'Added column Customers.LoyaltyPoints',
    'Changed column Products.Price (type int → decimal(18,2))',
    'Added column Products.CategoryId',
    'Added column Products.Sku',
    'Added relation Products → Categories',
  ]);
  await applyUpdate(page);
  await expectElement(page, 'Categories');
  expect(await position(page, 'Customers')).toEqual(customers);
  expect(await overlapping(page, ['Categories'])).toEqual([]);

  await page.getByTestId('canvas').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(() => docState(page)).toEqual(before);
});

const SHOP = `namespace Shop.Domain;
public class Customer { public int Id {get;set;} public string Name {get;set;} }
public class Order { public int Id {get;set;} public Customer Buyer {get;set;} public List<IDomainEvent> Events {get;set;} }
public interface IDomainEvent {}
public record OrderPlacedEvent(int OrderId) : IDomainEvent;
public class Db : DbContext { public DbSet<Customer> Customers {get;set;} public DbSet<Order> Orders {get;set;} }`;

const choiceLines = (page: Page) =>
  dialogOf(page).getByTestId('code-choice-changes').getByRole('listitem');

async function openChoices(page: Page, folder: string) {
  await openUpdate(page);
  await chooseCode(page, folder);
  await expect(dialogOf(page).getByTestId('code-more')).toBeVisible();
}

async function moreOptions(page: Page) {
  const more = dialogOf(page).getByTestId('code-more');
  if ((await more.getAttribute('open')) === null) await more.locator('summary').click();
}

test('klasser: valgene kan ændres ved opdatering, huskes og nulstilles', async ({
  page,
}, testInfo) => {
  const folder = testInfo.outputPath('Shop');
  const write = writer(folder);
  write(SHOP);
  await openApp(page);
  await importCode(page, folder, 'class');
  await drag(page, 'Customer', -60, 90);
  await page.getByRole('button', { name: 'New note' }).click();
  await page.getByRole('textbox', { name: 'Note' }).fill('Husk samtykke');
  await page.keyboard.press('Control+Enter');
  const customer = await position(page, 'Customer');
  const note = await position(page, 'Husk samtykke');
  const before = await docState(page);

  write(SHOP.replace('public string Name {get;set;}', '$& public int Age {get;set;}'));
  await openChoices(page, folder);
  await expect(dialogOf(page).getByLabel('Data model (EF Core)')).toBeChecked();
  await moreOptions(page);
  await expect(dialogOf(page).getByLabel('Domain events (2)')).not.toBeChecked();
  await dialogOf(page).getByLabel('Domain events (2)').check();
  await showChanges(page);
  await expect(dialogOf(page)).toContainText('Changes in the code');
  await expect(changeLines(page)).toHaveText(['Added member Customer.Age']);
  await expect(dialogOf(page)).toContainText('Because of your new choices');
  await expect(choiceLines(page)).toHaveText([
    'Removed member Order.Events',
    'Added class IDomainEvent',
    'Added class OrderPlacedEvent',
    'Added relation OrderPlacedEvent → IDomainEvent',
    'Added relation Order → IDomainEvent',
  ]);
  await applyUpdate(page);
  await expectElement(page, 'OrderPlacedEvent');
  expect(await position(page, 'Customer')).toEqual(customer);
  expect(await position(page, 'Husk samtykke')).toEqual(note);
  expect(await overlapping(page, ['OrderPlacedEvent'])).toEqual([]);

  // Diagrammet husker de nye valg; nulstillingen går tilbage til importens.
  await openChoices(page, folder);
  await expect(dialogOf(page).getByLabel('Domain events (2)')).toBeChecked();
  await showChanges(page);
  await expect(dialogOf(page)).toContainText('The diagram matches the code.');
  await dialogOf(page).getByRole('button', { name: 'Back to the choices' }).click();
  await dialogOf(page)
    .getByRole('button', { name: 'Reset to the choices from the import' })
    .click();
  await expect(dialogOf(page).getByLabel('Domain events (2)')).not.toBeChecked();
  await showChanges(page);
  await expect(choiceLines(page)).toHaveText([
    'Added member Order.Events',
    'Removed class IDomainEvent',
    'Removed class OrderPlacedEvent',
    'Removed relation OrderPlacedEvent → IDomainEvent',
    'Removed relation Order → IDomainEvent',
  ]);
  await applyUpdate(page);
  await expect
    .poll(async () => (await docState(page)).nodes.map((n) => n.text).sort())
    .toEqual(before.nodes.map((n) => n.text).sort());
  expect(await position(page, 'Customer')).toEqual(customer);
  expect(await position(page, 'Husk samtykke')).toEqual(note);
});

test('klasser: et diagram i domænemodellen beholder den ved opdatering', async ({
  page,
}, testInfo) => {
  const folder = testInfo.outputPath('Shop');
  writer(folder)(SHOP);
  await openApp(page);
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  await chooseCode(page, folder);
  await moreOptions(page);
  await dialogOf(page).getByLabel('Domain model').check();
  await dialogOf(page).getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialogOf(page)).toHaveCount(0);

  // Det diagrammet husker, gælder, uanset hvad der siden er husket for mappen.
  await page.evaluate(() => localStorage.removeItem('schemawerk.codeFocus'));
  await openChoices(page, folder);
  await expect(dialogOf(page).getByTestId('code-more')).toHaveAttribute('open');
  await expect(dialogOf(page).getByLabel('Domain model')).toBeChecked();
  await showChanges(page);
  await expect(dialogOf(page)).toContainText('The diagram matches the code.');
});
