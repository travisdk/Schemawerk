// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import {
  SAMPLE,
  expectOutline,
  node,
  outline,
  typeAndCommit,
  useFallbackFileApi,
  welcome,
} from './helpers';

/** Svaret på bekræftelsesdialoger (standard: acceptér). */
let confirmAnswer = true;

test.beforeEach(async ({ page }) => {
  confirmAnswer = true;
  page.on('dialog', (dialog) => void (confirmAnswer ? dialog.accept() : dialog.dismiss()));
});

test('starter på velkomstskærmen med alle diagramtyper og uden lærred', async ({ page }) => {
  await page.goto('/');
  const screen = welcome(page);
  await expect(screen).toBeVisible();
  for (const label of [
    'Mind map',
    'UML class diagram',
    'UML use case diagram',
    'UML state diagram',
    'UML activity diagram',
    'UML sequence diagram',
  ]) {
    await expect(screen.getByRole('button', { name: label, exact: true })).toBeVisible();
  }
  await expect(screen.getByRole('button', { name: /Open file/ })).toBeVisible();
  await expect(screen.getByRole('button', { name: 'Import' })).toBeVisible();
  await expect(page.locator('.react-flow')).toHaveCount(0);
  await expect(page.getByRole('toolbar')).toHaveCount(0);
  await expect(page).toHaveTitle('Schemawerk');
});

test('valg af diagramtype åbner et tomt diagram med fokus på lærredet', async ({ page }) => {
  await page.goto('/');
  await welcome(page).getByRole('button', { name: 'UML class diagram', exact: true }).click();
  await expect(welcome(page)).toHaveCount(0);
  await expect(page.getByRole('toolbar')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.schemawerk?.store.getState().doc.diagramType))
    .toBe('uml-class');
  await expect(page).toHaveTitle(/– Schemawerk$/);
  // Tastaturet virker straks: Insert opretter en klasse og starter redigering af navnet.
  await page.keyboard.press('Insert');
  await expect(page.getByRole('textbox', { name: 'Class name' })).toBeFocused();
});

test('importér fra velkomstskærmen', async ({ page }) => {
  await page.goto('/');
  await welcome(page).getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Markdown outline/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill(SAMPLE);
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(welcome(page)).toHaveCount(0);
  await expectOutline(page, SAMPLE);
});

for (const how of ['knap', 'genvej'] as const) {
  test(`åbn fil fra velkomstskærmen (${how})`, async ({ page }) => {
    await useFallbackFileApi(page);
    await page.goto('/');
    await expect(welcome(page)).toBeVisible();
    const file = {
      name: 'gemt.swerk',
      mimeType: 'application/json',
      buffer: Buffer.from(
        await page.evaluate((md) => {
          const api = window.schemawerk;
          if (!api) throw new Error('Editor-API mangler');
          const mindmap = api.store.getState().registry.get('mindmap');
          const doc = mindmap?.textImports?.[0]?.import(md);
          return JSON.stringify({ format: 'schemawerk', ...doc });
        }, SAMPLE),
      ),
    };

    const chooser = page.waitForEvent('filechooser');
    if (how === 'knap')
      await welcome(page)
        .getByRole('button', { name: /Open file/ })
        .click();
    else await page.keyboard.press('Control+o');
    await (await chooser).setFiles(file);
    await expect(welcome(page)).toHaveCount(0);
    await expect(node(page, 'A')).toBeVisible();
    await expect(page.getByTestId('document-title')).toHaveText('gemt.swerk');
  });
}

test('autosave gemmer ikke velkomstskærmens pladsholder', async ({ page }) => {
  await page.goto('/');
  await expect(welcome(page)).toBeVisible();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(welcome(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('schemawerk.autosave.v1'))).toBeNull();
  // Ctrl+N og indsæt gør intet på velkomstskærmen.
  await page.keyboard.press('Control+n');
  await expect(welcome(page)).toBeVisible();
  expect(await outline(page)).toBe('# Central idea\n');
});

test('velkomstpanelet er centreret, og toppen er synlig i et lavt vindue', async ({ page }) => {
  await page.goto('/');
  const panel = page.locator('.dmx-welcome-inner');
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  if (!box) throw new Error('Panel mangler');
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
  // Lodret centreret når panelet er lavere end vinduet; ellers starter det øverst (med eksemplerne
  // er det typisk højere end vinduet, og man ruller ned).
  if (box.height < height) expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(2);
  else expect(box.y).toBeGreaterThanOrEqual(0);

  await page.setViewportSize({ width: 900, height: 360 });
  const low = await panel.boundingBox();
  expect(low?.y).toBeGreaterThanOrEqual(0);
  await expect(page.getByRole('heading', { name: 'Welcome to Schemawerk' })).toBeInViewport();
});

test('Startside-knappen vender tilbage til velkomstskærmen', async ({ page }) => {
  await page.goto('/');
  await welcome(page).getByRole('button', { name: 'UML class diagram', exact: true }).click();
  await expect(page.getByRole('toolbar')).toBeVisible();
  await page.getByRole('button', { name: 'Start page' }).click();
  await expect(welcome(page)).toBeVisible();
  await expect(page.getByRole('toolbar')).toHaveCount(0);
  await expect(page).toHaveTitle('Schemawerk');
  await welcome(page).getByRole('button', { name: 'Mind map', exact: true }).click();
  await expect(node(page, 'Central idea')).toBeVisible();
});

test('Startside med ugemte ændringer spørger først og glemmer autosave', async ({ page }) => {
  await page.goto('/');
  await welcome(page).getByRole('button', { name: 'Mind map', exact: true }).click();
  await expect(node(page, 'Central idea')).toBeVisible();
  await page.keyboard.press('Tab');
  await typeAndCommit(page, 'Ny gren');
  await expect(page.getByLabel('Unsaved changes')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('schemawerk.autosave.v1')))
    .not.toBeNull();

  // Fortryd: dokumentet bliver.
  confirmAnswer = false;
  await page.getByRole('button', { name: 'Start page' }).click();
  await expect(page.getByRole('toolbar')).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);

  // Kassér: velkomstskærmen, og en genindlæsning åbner ikke det lukkede dokument.
  confirmAnswer = true;
  await page.getByRole('button', { name: 'Start page' }).click();
  await expect(welcome(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('schemawerk.autosave.v1'))).toBeNull();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(welcome(page)).toBeVisible();
});

test('autosave fra før omdøbningen flyttes til den nye nøgle og gendannes', async ({ page }) => {
  // Et autosave-dokument i det gamle format under den gamle nøgle.
  await page.goto('/');
  // Editor-API'et sættes, når appen er monteret; vent på det (ellers et kapløb på en travl maskine).
  await page.waitForFunction(() => window.schemawerk !== undefined);
  const old = await page.evaluate(() => {
    const api = window.schemawerk;
    if (!api) throw new Error('Editor-API mangler');
    const mindmap = api.store.getState().registry.get('mindmap');
    const doc = mindmap?.textImports?.[0]?.import('# Fra gammel autosave\n- Gren\n');
    return JSON.stringify({
      document: JSON.stringify({ ...doc, format: 'diagrammix', schemaVersion: 1 }),
      fileName: 'gammel.diagrammix',
      dirty: true,
      savedAt: '2026-11-01T00:00:00.000Z',
    });
  });
  await page.evaluate((value) => {
    localStorage.clear();
    localStorage.setItem('diagrammix.autosave.v1', value);
  }, old);
  await page.reload();
  await expect(welcome(page)).toHaveCount(0);
  await expect(node(page, 'Fra gammel autosave')).toBeVisible();
  await expect(page.getByTestId('document-title')).toHaveText('gammel.diagrammix');
  const keys = await page.evaluate(() => ({
    old: localStorage.getItem('diagrammix.autosave.v1'),
    next: localStorage.getItem('schemawerk.autosave.v1'),
  }));
  expect(keys.old).toBeNull();
  expect(keys.next).not.toBeNull();
  // Ved næste autosave skrives det nye format.
  await page.keyboard.press('Tab');
  await page.keyboard.type('Ny gren');
  await page.keyboard.press('Enter');
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const record = JSON.parse(localStorage.getItem('schemawerk.autosave.v1') ?? '{}') as {
          document?: string;
        };
        return (JSON.parse(record.document ?? '{}') as { format?: string }).format;
      }),
    )
    .toBe('schemawerk');
});
