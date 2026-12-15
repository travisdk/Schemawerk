// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { newDocument, node, openApp } from './helpers';

const form = (page: Page) => page.getByRole('group', { name: 'Class' });

/** Redigerer klassen med navnet `name`: dobbeltklik, og kør `edit` i formularen. */
async function editClass(page: Page, name: string, edit: () => Promise<void>, save = true) {
  await node(page, name).dblclick();
  await expect(form(page)).toBeVisible();
  await edit();
  if (save) {
    await page.keyboard.press('Control+Enter');
    await expect(form(page)).toHaveCount(0);
  }
}

async function addAttribute(page: Page, text: string) {
  await form(page).getByRole('button', { name: 'Add attribute' }).click();
  await page.keyboard.type(text);
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await newDocument(page, 'UML class diagram');
  await expect(node(page, 'Class')).toBeVisible();
});

test('en ukendt type giver en advarsel i formularen, en kendt klasse gør ikke', async ({
  page,
}) => {
  await editClass(page, 'Class', async () => {
    await form(page).getByRole('textbox', { name: 'Class name' }).fill('Person');
    await addAttribute(page, 'name: Strng');
    await expect(form(page)).toContainText('Unknown type: Strng');
  });

  await page.getByRole('button', { name: 'New class' }).click();
  await form(page).getByRole('textbox', { name: 'Class name' }).fill('Address');
  await page.keyboard.press('Control+Enter');
  await expect(form(page)).toHaveCount(0);

  await editClass(page, 'Person', async () => {
    await form(page).getByRole('textbox', { name: 'Attribute 1' }).fill('home: Address');
    await expect(form(page)).not.toContainText('Unknown type');
    await addAttribute(page, 'tags: List<Address>');
    await expect(form(page)).not.toContainText('Unknown type');
  });
});

test('C#-eksporten har «PascalCase for members» slået til, så name bliver Name', async ({
  page,
}) => {
  await editClass(page, 'Class', async () => {
    await form(page).getByRole('textbox', { name: 'Class name' }).fill('Person');
    await addAttribute(page, 'name: string');
  });
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Export code' });
  await expect(dialog.getByRole('checkbox', { name: 'PascalCase for members' })).toBeChecked();
  await expect(dialog.getByTestId('code-preview')).toContainText('public string Name');
  await dialog.getByRole('checkbox', { name: 'PascalCase for members' }).uncheck();
  await expect(dialog.getByTestId('code-preview')).toContainText('public string name');
});
