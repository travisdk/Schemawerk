// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { createZip } from '@schemawerk/core';
import { importOutline, node, openApp, useFallbackFileApi } from './helpers';

const fixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'packages',
  'diagrams',
  'mindmap',
  'fixtures',
);

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
  await openApp(page);
});

/** Åbner importdialogen for et format og vælger en fil via filvælgeren. */
async function importFile(
  page: Page,
  format: string,
  file: string,
  button: 'From file…' | 'Choose file…',
) {
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page
    .getByRole('menuitem', {
      name: new RegExp(`^${format.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
    })
    .click();
  const dialog = page.getByRole('dialog');
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: button }).click();
  await (await chooser).setFiles(file);
  return dialog;
}

test('FreeMind/Freeplane-fil importeres med side, folding og advarsel om det udeladte', async ({
  page,
}) => {
  const dialog = await importFile(
    page,
    'FreeMind',
    join(fixtures, 'freeplane-trip.mm'),
    'From file…',
  );
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(node(page, 'Weekend trip')).toBeAttached();
  await expect(node(page, 'Things to see')).toBeAttached();
  await expect(page.getByText(/Left out 5 thing/)).toBeVisible();
});

test('OPML-fil importeres', async ({ page }) => {
  const dialog = await importFile(page, 'OPML', join(fixtures, 'opml-tool.opml'), 'From file…');
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(node(page, 'Projekt & mål')).toBeAttached();
  // Roden er foldet i filen, så børnene skjules på lærredet; de findes i dokumentet med sider.
  const sides = await page.evaluate(() =>
    Object.fromEntries(
      (window.schemawerk?.store.getState().doc.nodes ?? []).map((n) => [
        n.text,
        n.data.side ?? null,
      ]),
    ),
  );
  expect(sides).toMatchObject({ Marked: 'right', Team: 'left' });
});

test('XMind-fil med flere ark: ark vælges i dialogen', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'xmind-e2e-'));
  const xmind = join(dir, 'plan.xmind');
  writeFileSync(
    xmind,
    createZip([
      { path: 'content.json', text: readFileSync(join(fixtures, 'xmind', 'content.json'), 'utf8') },
    ]),
  );
  const dialog = await importFile(page, 'XMind', xmind, 'Choose file…');
  await dialog.getByLabel('Sheet').selectOption({ label: 'Efterår' });
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(node(page, 'Efteråret')).toBeAttached();
  await expect(node(page, 'Høst')).toBeAttached();
});

test('mind map eksporteres til Mermaid og kan læses igen', async ({ page }) => {
  await importOutline(page, '# Projekt\n- A\n  - A1\n- B', 'Markdown outline');
  await page.getByRole('button', { name: 'Export' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /^Mermaid mindmap/ }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/\.mmd$/);
  const text = readFileSync(await download.path(), 'utf8');
  expect(text).toContain('mindmap');
  expect(text).toContain('"Projekt"');
});

test('Mermaid- og PlantUML-tekst indsat i Markdown-importen genkendes automatisk', async ({
  page,
}) => {
  await importOutline(
    page,
    '@startmindmap\n* Køkken\n** Madplaner\n@endmindmap',
    'Markdown outline',
  );
  await expect(node(page, 'Køkken')).toBeAttached();
  await expect(node(page, 'Madplaner')).toBeAttached();
  await expect(page.getByText(/recognised as PlantUML mindmap/)).toBeVisible();
});

/** «Import file…» vælger filen og læser formatet fra endelsen (ingen formatdialog). */
async function importDirectly(page: Page, file: string) {
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'Import file…' }).click();
  await (await chooser).setFiles(file);
}

test('Importér fil… læser en .mm-fil direkte uden formatdialog', async ({ page }) => {
  await importDirectly(page, join(fixtures, 'freeplane-trip.mm'));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(node(page, 'Weekend trip')).toBeAttached();
  await expect(page.getByText(/Left out 5 thing/)).toBeVisible();
});

test('Importér fil… spørger om format når en .txt-fil ikke afgør det', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'file-import-e2e-'));
  const txt = join(dir, 'notes.txt');
  writeFileSync(txt, 'Plain text without any format marker\n');
  await importDirectly(page, txt);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Choose format' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Markdown outline' })).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Annullér', exact: false })
    .or(dialog.getByRole('button', { name: 'Cancel', exact: true }))
    .click();
  await expect(dialog).toBeHidden();
});
