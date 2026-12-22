// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { node, openApp, useFallbackFileApi } from './helpers';

const fixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'packages',
  'code-sync',
  'fixtures',
);

const hideButton = (page: Page) => page.getByRole('button', { name: 'Hide shared base classes' });

/** Generaliseringspilene i det synlige og det skjulte diagram. */
const arrows = (page: Page) =>
  page.evaluate(() => {
    const doc = window.schemawerk?.store.getState().doc;
    const isArrow = (e: { type: string }) => e.type === 'uml.generalization';
    return {
      visible: doc?.edges.filter(isArrow).length ?? -1,
      hidden: doc?.hidden?.edges.filter(isArrow).length ?? 0,
    };
  });

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
});

test('skjul fælles basisklasser: basen og pilene skjules, stereotypen vises, og det kan slås fra igen', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import code as a diagram' });
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choose folder…' }).click();
  await (await chooser).setFiles(join(fixtures, 'csharp-bases'));
  await expect(dialog.getByTestId('code-summary')).toBeVisible();

  // Fra start er valget slået fra: alle klasser og pile vises.
  await expect(dialog.getByLabel('Hide shared base classes (arrows included)')).not.toBeChecked();
  await dialog.getByLabel('Hide shared base classes (arrows included)').check();
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  // Uden advarsler lukker dialogen af sig selv.
  await expect(dialog).toBeHidden();

  // Entity<TId> arves af tre klasser og er skjult; Lookup<TKey> arves af to og bliver stående.
  await expect(node(page, 'Entity<TId>')).toHaveCount(0);
  await expect(node(page, 'Lookup<TKey>')).toBeAttached();
  await expect(node(page, 'Artist')).toContainText('«Entity»');
  await expect(node(page, 'Lookup<TKey>')).not.toContainText('«Entity»');
  expect(await arrows(page)).toEqual({ visible: 2, hidden: 3 });
  await expect(hideButton(page)).toHaveAttribute('aria-pressed', 'true');

  // Slået fra: basen og pilene vises igen, og stereotypen forsvinder. Intet går tabt.
  await hideButton(page).click();
  await expect(hideButton(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(node(page, 'Entity<TId>')).toBeAttached();
  await expect(node(page, 'Artist')).not.toContainText('«Entity»');
  expect(await arrows(page)).toEqual({ visible: 5, hidden: 0 });

  // Og til igen.
  await hideButton(page).click();
  await expect(node(page, 'Entity<TId>')).toHaveCount(0);
  expect(await arrows(page)).toEqual({ visible: 2, hidden: 3 });
});
