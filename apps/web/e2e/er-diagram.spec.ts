// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  connect,
  docState,
  importOutline,
  newDocument,
  node,
  openApp,
  useFallbackFileApi,
} from './helpers';

const entityForm = (page: Page) => page.getByRole('group', { name: 'Entity' });
const elementMenu = (page: Page) => page.getByRole('menu', { name: 'Element' });

async function startEr(page: Page) {
  await openApp(page, 'ER diagram');
  await expect(node(page, 'Entity')).toBeVisible();
}

/** Udfylder entitetsformularen: navn og attributter (én pr. linje), og gemmer. */
async function fillEntity(page: Page, name: string, attributes: readonly string[]) {
  const form = entityForm(page);
  await form.getByRole('textbox', { name: 'Entity name' }).fill(name);
  for (const [i, line] of attributes.entries()) {
    if (i === 0) await form.getByRole('button', { name: 'Add attribute' }).click();
    // Følgende linjer: Enter i en linje giver en ny linje under den.
    else await page.keyboard.press('Enter');
    await page.keyboard.type(line);
  }
  await page.keyboard.press('Control+Enter');
  await expect(form).toHaveCount(0);
}

/** Markerer et element via editorens API og åbner højreklikmenuen med tastaturet. */
async function elementMenuFor(page: Page, id: string) {
  await page.evaluate((x) => window.schemawerk?.store.getState().select(x), id);
  await page.getByTestId('canvas').focus();
  await page.keyboard.press('Shift+F10');
  await expect(elementMenu(page)).toBeVisible();
  return elementMenu(page);
}

test('opretter entiteter, attributter og en relation med fremmednøgle og kardinalitet', async ({
  page,
}) => {
  await startEr(page);
  await expect(page.getByTestId('document-title')).toHaveText('Untitled ER diagram');

  await node(page, 'Entity').dblclick();
  // Standardentiteten har allerede `id: int PK`; der tilføjes en linje under den.
  await fillEntity(page, 'customer', ['email: varchar(255) UQ NN']);
  await expect(node(page, 'customer').getByText('email')).toBeVisible();

  await page.getByRole('button', { name: 'New entity' }).click();
  await fillEntity(page, 'orders', ['id: int PK', 'note: text']);
  // Tegnet fra primærnøglen (customer) til fremmednøglen (orders): én ved start, nul eller flere ved slut.
  await connect(page, 'customer', 'orders');
  let doc = await docState(page);
  const edge = doc.edges[0];
  expect(edge).toMatchObject({
    type: 'er.non-identifying',
    data: { sourceCardinality: 'one', targetCardinality: 'zero-or-more' },
  });

  // Fremmednøgle til relationen og "nul eller én" i målenden, via højreklikmenuen.
  await (
    await elementMenuFor(page, edge?.id ?? '')
  )
    .getByRole('menuitem', { name: 'Add foreign key' })
    .click();
  const menu = await elementMenuFor(page, edge?.id ?? '');
  await menu.getByRole('menuitemradio', { name: 'Zero or one' }).last().click();
  doc = await docState(page);
  const orders = doc.nodes.find((n) => n.text === 'orders');
  expect(orders?.data.attributes).toContainEqual({
    name: 'customer_id',
    type: 'int',
    fk: true,
    nullable: false,
    relation: edge?.id,
    references: 'id',
  });
  expect(doc.edges[0]?.data.targetCardinality).toBe('zero-or-one');
  await expect(node(page, 'orders').getByText('FK')).toBeVisible();

  // Ét undo-trin pr. handling.
  await page.keyboard.press('Control+z');
  expect((await docState(page)).edges[0]?.data.targetCardinality).toBe('zero-or-more');
});

test('SQL-import viser advarsler for ignorerede sætninger og genkender dialekten', async ({
  page,
}) => {
  await startEr(page);
  await importOutline(
    page,
    'CREATE TABLE [customer] ([id] INT IDENTITY(1,1) PRIMARY KEY);\nGO\nCREATE TABLE [orders] ([id] INT PRIMARY KEY, [customer_id] INT NOT NULL REFERENCES [customer]([id]));\nINSERT INTO customer VALUES (1);',
    'SQL (CREATE TABLE)',
  );
  await expect(node(page, 'orders')).toBeVisible();
  await expect(page.getByTestId('document-title')).toHaveText('Database (SQL Server)');
  await expect(page.getByText(/Imported with 2 warning/)).toBeVisible();
});

test.describe('filer', () => {
  test.beforeEach(async ({ page }) => {
    await useFallbackFileApi(page);
  });

  test('gemmer, åbner og eksporterer til SQL i den valgte dialekt', async ({ page }) => {
    await startEr(page);
    await importOutline(
      page,
      'erDiagram\n  CUSTOMER ||--o{ ORDERS : places\n  CUSTOMER {\n    int id PK\n  }\n  ORDERS {\n    int id PK\n    int customer_id FK\n  }',
      'Mermaid (ER)',
    );
    await expect(node(page, 'ORDERS')).toBeVisible();
    const original = await docState(page);

    const savePending = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    const saved = await savePending;
    // WebKit erstatter mellemrum i forslaget til filnavn.
    expect(saved.suggestedFilename()).toMatch(/^ER.diagram\.swerk$/);
    const savedText = await readFile(await saved.path(), 'utf8');
    expect(JSON.parse(savedText).diagramType).toBe('er');

    await newDocument(page, 'Mind map');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Open' }).click();
    await (
      await chooser
    ).setFiles({
      name: 'shop.swerk',
      mimeType: 'application/json',
      buffer: Buffer.from(savedText),
    });
    await expect(node(page, 'ORDERS')).toBeVisible();
    expect(await docState(page)).toEqual(original);

    for (const [dialect, expected] of [
      [
        'PostgreSQL',
        'ALTER TABLE ORDERS ADD CONSTRAINT fk_orders_customer_id FOREIGN KEY (customer_id) REFERENCES CUSTOMER (id);',
      ],
      [
        'SQLite',
        '  CONSTRAINT fk_orders_customer_id FOREIGN KEY (customer_id) REFERENCES CUSTOMER (id)',
      ],
    ] as const) {
      await page.getByRole('button', { name: 'Export' }).click();
      const pending = page.waitForEvent('download');
      await page.getByRole('menuitem', { name: new RegExp(`^SQL \\(${dialect}\\)`) }).click();
      const file = await pending;
      expect(file.suggestedFilename()).toBe('shop.sql');
      const sql = await readFile(await file.path(), 'utf8');
      expect(sql).toContain('CREATE TABLE CUSTOMER (');
      expect(sql).toContain(expected);
    }
  });
});
