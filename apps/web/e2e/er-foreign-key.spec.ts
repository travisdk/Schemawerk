// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import {
  customerAndOrder,
  drawCustomerToOrder,
  entityForm,
  lineMenu,
  selectLine,
} from './er-fk-helpers';
import { node, useFallbackFileApi } from './helpers';

const ORDER = ['id: int PK', 'customer_id: int FK', 'date: date'];
const LINKED = 'Foreign key: Order.customer_id → Customer.id';
const NOT_LINKED = 'No foreign key';

const toolbarGroup = (page: Page, name: string | RegExp) =>
  page.getByRole('toolbar').getByRole('button', { name });

/** Åbner Export → Code og vælger C# with EF Core; returnerer dialogen. */
async function efCoreExport(page: Page) {
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Export code' });
  await dialog.getByRole('combobox').first().selectOption({ label: 'C# with EF Core' });
  return dialog;
}

/** Redigerer Order: dobbeltklik, og kører `edit` i formularen, og gemmer. */
async function editOrder(page: Page, edit: () => Promise<void>) {
  await node(page, 'Order').dblclick();
  await expect(entityForm(page)).toBeVisible();
  await edit();
  await page.keyboard.press('Control+Enter');
  await expect(entityForm(page)).toHaveCount(0);
}

test('en tegnet relation tegnes og kobles til customer_id', async ({ page }) => {
  await customerAndOrder(page, ORDER);
  await drawCustomerToOrder(page);
  await selectLine(page);
  await expect(toolbarGroup(page, LINKED)).toBeEnabled();
  await expect(page.getByRole('toolbar').getByText(NOT_LINKED)).toHaveCount(0);
  const menu = await lineMenu(page);
  await expect(menu.getByText(LINKED)).toBeVisible();
});

test('en kolonne tilføjet bagefter kobles, og en omdøbt kobles', async ({ page }) => {
  await customerAndOrder(page, ['id: int PK', 'cust: int FK']);
  await drawCustomerToOrder(page);
  await selectLine(page);
  await expect(toolbarGroup(page, NOT_LINKED)).toBeVisible();

  await editOrder(page, async () => {
    await entityForm(page).getByRole('button', { name: 'Add attribute' }).click();
    await page.keyboard.type('customer_id: int');
  });
  await selectLine(page);
  await expect(toolbarGroup(page, LINKED)).toBeVisible();

  await editOrder(page, async () => {
    await entityForm(page).getByRole('textbox', { name: 'Attribute 3' }).fill('customerId: int FK');
  });
  await selectLine(page);
  await expect(toolbarGroup(page, 'Foreign key: Order.customerId → Customer.id')).toBeVisible();
});

test('en tabel i flertal (Customers) kobles også', async ({ page }) => {
  await customerAndOrder(page, ORDER);
  await node(page, 'Customer').dblclick();
  await entityForm(page).getByRole('textbox', { name: 'Entity name' }).fill('Customers');
  await page.keyboard.press('Control+Enter');
  await expect(entityForm(page)).toHaveCount(0);
  await drawCustomerToOrder(page, 'Customers');
  await selectLine(page);
  await expect(toolbarGroup(page, 'Foreign key: Order.customer_id → Customers.id')).toBeVisible();
});

test('menuen viser kolonnerne som valg og «Ingen» holder, også ved eksport', async ({ page }) => {
  await customerAndOrder(page, ORDER);
  await drawCustomerToOrder(page);
  await selectLine(page);
  await toolbarGroup(page, LINKED).click();
  await expect(page.getByRole('menuitemcheckbox', { name: 'customer_id' })).toBeChecked();
  await expect(page.getByRole('menuitemcheckbox', { name: 'date' })).not.toBeChecked();
  await expect(page.getByRole('menuitemcheckbox', { name: 'None' })).not.toBeChecked();
  await page.getByRole('menuitemcheckbox', { name: 'None' }).click();

  await expect(toolbarGroup(page, NOT_LINKED)).toBeVisible();
  const dialog = await efCoreExport(page);
  await expect(dialog).toContainText('has no foreign key');
  await dialog.getByRole('button', { name: 'Customer.cs' }).click();
  await expect(dialog.getByTestId('code-preview')).toContainText('class Customer');
  await expect(dialog.getByTestId('code-preview')).not.toContainText('ICollection<Order>');
  await page.keyboard.press('Escape');

  await selectLine(page);
  await page.keyboard.press('Control+z');
  await selectLine(page);
  await expect(toolbarGroup(page, LINKED)).toBeVisible();
});

for (const [name, column, id, customer] of [
  [
    'påkrævet FK (NN)',
    'customer_id: int FK NN',
    'public int CustomerId',
    'public Customer Customer { get; set; } = null!;',
  ],
  [
    'valgfri FK',
    'customer_id: int FK',
    'public int? CustomerId',
    'public Customer? Customer { get; set; }',
  ],
] as const) {
  test(`EF Core-eksporten giver navigationer i begge ender (${name})`, async ({ page }) => {
    await customerAndOrder(page, ['id: int PK', column, 'date: date']);
    await drawCustomerToOrder(page);
    const dialog = await efCoreExport(page);
    const preview = dialog.getByTestId('code-preview');
    await dialog.getByRole('button', { name: 'Customer.cs' }).click();
    await expect(preview).toContainText('public ICollection<Order> Orders { get; set; }');
    await dialog.getByRole('button', { name: 'Order.cs' }).click();
    await expect(preview).toContainText(id);
    await expect(preview).toContainText(customer);
    await expect(dialog).not.toContainText('has no foreign key');
  });
}

const col = (name: string, extra: object = {}) => ({ name, type: 'int', ...extra });
const table = (id: string, text: string, x: number, y: number, attributes: object[]) => ({
  id,
  type: 'er.entity',
  text,
  data: { x, y, attributes },
});
const edge = (id: string, source: string, target: string) => ({
  id,
  type: 'er.non-identifying',
  source,
  target,
  data: { sourceCardinality: 'one', targetCardinality: 'zero-or-more' },
});

/** En fil fra før koblingen: tabellerne er forbundet, men ingen kolonne hører til en relation. */
const OLD_FILE = JSON.stringify({
  format: 'schemawerk',
  schemaVersion: 5,
  id: 'doc_old',
  diagramType: 'er',
  metadata: {
    title: 'Gammel',
    createdAt: '2026-01-01T00:00:00Z',
    modifiedAt: '2026-01-01T00:00:00Z',
  },
  nodes: [
    table('c', 'Customer', 0, 0, [col('id', { pk: true }), col('name', { type: 'string' })]),
    table('o', 'Order', 320, 0, [
      col('id', { pk: true }),
      col('customer_id', { fk: true }),
      col('note', { type: 'text' }),
    ]),
    table('l', 'OrderLine', 320, 260, [
      col('id', { pk: true }),
      col('order_id', { fk: true }),
      col('product_id', { fk: true }),
    ]),
    table('p', 'Product', 0, 260, [col('id', { pk: true }), col('name', { type: 'string' })]),
  ],
  edges: [edge('e1', 'c', 'o'), edge('e2', 'o', 'l'), edge('e3', 'p', 'l')],
});

test('en ældre fil: relationerne er koblet ud fra navnene, og et valg får ikke linjen til at forsvinde', async ({
  page,
}) => {
  await useFallbackFileApi(page);
  await customerAndOrder(page, ORDER);
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (
    await chooser
  ).setFiles({ name: 'Gammel.swerk', mimeType: 'application/json', buffer: Buffer.from(OLD_FILE) });
  await expect(page.getByTestId('document-title')).toHaveText('Gammel.swerk');
  const lines = page.locator('.react-flow__edge');
  await expect(lines).toHaveCount(3);

  await selectLine(page, 0);
  await expect(toolbarGroup(page, /^Foreign key: \w+\.\w+ → \w+\.id$/)).toBeVisible();
  await toolbarGroup(page, /^Foreign key:/).click();
  await page.getByRole('menuitemcheckbox', { name: 'None' }).click();
  await expect(lines).toHaveCount(3);
  await selectLine(page, 0);
  await expect(toolbarGroup(page, NOT_LINKED)).toBeVisible();

  await page.keyboard.press('Control+z');
  await expect(lines).toHaveCount(3);
  await selectLine(page, 0);
  await expect(toolbarGroup(page, /^Foreign key:/)).toBeVisible();
});
