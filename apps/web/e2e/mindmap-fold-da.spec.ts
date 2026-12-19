// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { node } from './helpers';

test.use({ locale: 'da-DK' });

test('fold-handlingen hedder «Fold ind» og «Fold ud», og mærkaten siger det på dansk', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('region', { name: 'Velkommen til Schemawerk' })
    .getByRole('button', { name: 'Mind map', exact: true })
    .click();
  await page.getByRole('button', { name: 'Importér', exact: true }).click();
  await page.getByRole('menuitem', { name: /^Markdown-outline/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('# P\n- A\n  - A1\n    - X\n  - A2\n- B\n');
  await dialog.getByRole('button', { name: 'Importér', exact: true }).click();
  await expect(dialog).toBeHidden();

  await node(page, 'A').click();
  const toolbar = page.getByRole('toolbar');
  await expect(toolbar.getByRole('button', { name: /^Fold ind/ })).toBeVisible();
  await node(page, 'A').click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Fold ind/ }).click();

  await expect(toolbar.getByRole('button', { name: /^Fold ud/ })).toBeVisible();
  await expect(toolbar.getByRole('button', { name: /^Fold ind/ })).toHaveCount(0);
  await expect(node(page, 'A').locator('.mm-badge')).toHaveAttribute(
    'aria-label',
    '2 underemner skjult (3 i alt)',
  );
  await node(page, 'A').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: /^Fold ud/ })).toBeVisible();
  await page.keyboard.press('Escape');
});
