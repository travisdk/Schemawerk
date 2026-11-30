// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { useFallbackFileApi, welcome } from './helpers';

/** Diagramtyperne med deres to eksempler (engelske navne). */
const EXAMPLES = [
  ['Mind map', 'mindmap', 'Weekend trip', 'Project plan'],
  ['UML class diagram', 'uml-class', 'Customer and order', 'Webshop'],
  ['UML use case diagram', 'uml-usecase', 'Café', 'Library system'],
  ['UML state diagram', 'uml-state', 'Door', 'Life of an order'],
  ['UML activity diagram', 'uml-activity', 'Making coffee', 'Order processing'],
  ['UML sequence diagram', 'uml-sequence', 'Buying a coffee', 'Login with token'],
  ['ER diagram', 'er', 'Library database', 'Webshop database'],
] as const;

/** Dokumentet i editoren: type, titel, filnavn og om det er gemt. */
function opened(page: Page) {
  return page.evaluate(() => {
    const s = window.schemawerk?.store.getState();
    if (!s) throw new Error('Editor-API mangler');
    return {
      type: s.doc.diagramType,
      title: s.doc.metadata.title,
      fileName: s.fileName,
      fileRef: s.fileRef,
      nodes: s.doc.nodes.length,
    };
  });
}

async function expectNewDocument(page: Page, type: string, title: string) {
  await expect.poll(async () => (await opened(page)).title).toBe(title);
  const doc = await opened(page);
  expect(doc).toMatchObject({ type, fileName: null, fileRef: null });
  expect(doc.nodes).toBeGreaterThan(1);
  await expect(page.getByTestId('document-title')).toHaveText(title);
  await expect(page.locator('[data-testid="diagram-node"]').first()).toBeVisible();
}

test('velkomstskærmen viser eksempler grupperet efter type og åbner dem som nye dokumenter', async ({
  page,
}) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/');
  const section = welcome(page).getByRole('region', { name: 'Examples' });
  await expect(section).toBeVisible();
  for (const [typeName, type, first] of EXAMPLES) {
    const card = section.getByRole('group', { name: typeName }).getByRole('button', {
      name: first,
      exact: true,
    });
    await expect(card.locator('img')).toHaveAttribute('src', /^data:image\/svg\+xml/);
    await card.click();
    await expectNewDocument(page, type, first);
    await page.getByRole('button', { name: 'Start page' }).click();
    await expect(section).toBeVisible();
  }
});

test('menuen Examples åbner eksempler for alle typer', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/');
  await welcome(page).getByRole('button', { name: 'Mind map', exact: true }).click();
  for (const [, type, , second] of EXAMPLES) {
    await page.getByRole('button', { name: 'Examples' }).click();
    await page.getByRole('menuitem', { name: second, exact: true }).click();
    await expectNewDocument(page, type, second);
  }
});

test.describe('filer', () => {
  test.beforeEach(async ({ page }) => {
    await useFallbackFileApi(page);
  });

  test('et eksempel gemmes som en ny fil og kan eksporteres til PNG', async ({ page }) => {
    await page.goto('/');
    await welcome(page)
      .getByRole('region', { name: 'Examples' })
      .getByRole('button', { name: 'Webshop database', exact: true })
      .click();
    await expectNewDocument(page, 'er', 'Webshop database');

    // Gem beder om et nyt filnavn (her: downloadet får eksemplets titel), eksemplet selv røres ikke.
    const savePending = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    const saved = await savePending;
    expect(saved.suggestedFilename()).toMatch(/^Webshop.database\.swerk$/);
    expect(JSON.parse(await readFile(await saved.path(), 'utf8')).id).not.toBe('example-webshop');

    await page.getByRole('button', { name: 'Export' }).click();
    const pngPending = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^PNG/ }).click();
    const png = await readFile(await (await pngPending).path());
    expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
});
