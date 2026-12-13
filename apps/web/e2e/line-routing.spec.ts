// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { docState, importOutline, node, openApp, useFallbackFileApi, welcome } from './helpers';

/** Antal punkter i en relations sti, og om alle stykker er vandrette/lodrette. */
async function lineShape(page: Page, edgeId: string) {
  const d =
    (await page.locator(`[data-relation-id="${edgeId}"] .uml-line`).getAttribute('d')) ?? '';
  const points = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const axisAligned = points
    .slice(1)
    .every(([x, y], i) => x === points[i]?.[0] || y === points[i]?.[1]);
  return { count: points.length, axisAligned };
}

async function chooseLines(page: Page, name: 'Straight' | 'Right angles') {
  await page.getByRole('button', { name: /^Lines: / }).click();
  await page.getByRole('menuitemradio', { name }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^Lines: ${name}`) })).toBeVisible();
}

test('linjer med rette vinkler for hele diagrammet og for én relation', async ({ page }) => {
  await openApp(page, 'UML class diagram');
  await importOutline(
    page,
    '@startuml\nclass Kunde\nclass Ordre\nclass Vare\nKunde --> Ordre\nKunde --> Vare\n@enduml',
    'PlantUML (class)',
  );
  await expect(node(page, 'Vare')).toBeVisible();
  // Et lille diagram uden eget valg har rette vinkler. Læg Vare skråt for Kunde (ned og til siden,
  // uanset arrangeringen), så linjen skal knække.
  const doc = await docState(page);
  const [toOrdre, toVare] = doc.edges.map((e) => e.id);
  if (!toOrdre || !toVare) throw new Error('mangler relationer');
  await node(page, 'Vare').click();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowDown');
  for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByRole('button', { name: /^Lines: Right angles/ })).toBeVisible();
  expect((await docState(page)).styles['@document']).toBeUndefined();
  const bent = await lineShape(page, toVare);
  expect(bent.count).toBeGreaterThan(2);
  expect(bent.axisAligned).toBe(true);

  // Valget for hele diagrammet gemmes: lige linjer og tilbage til rette vinkler.
  await chooseLines(page, 'Straight');
  expect((await docState(page)).styles['@document']).toEqual({ routing: 'straight' });
  expect((await lineShape(page, toVare)).count).toBe(2);
  await chooseLines(page, 'Right angles');
  expect((await docState(page)).styles['@document']).toEqual({ routing: 'orthogonal' });

  // Relationens egen menu (markér den og åbn menuen med tastaturet): kun den bliver lige.
  await page.evaluate((id) => window.schemawerk?.store.getState().select(id), toVare);
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu', { name: 'Element' });
  await expect(menu.getByRole('menuitemradio', { name: 'Right angles' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await menu.getByRole('menuitemradio', { name: 'Straight' }).click();
  expect((await lineShape(page, toVare)).count).toBe(2);
  expect((await docState(page)).styles[toVare]).toEqual({ routing: 'straight' });

  // Fortryd: relationen følger igen diagrammets rette vinkler, og til sidst er valget væk.
  await page.keyboard.press('Control+z');
  expect((await lineShape(page, toVare)).count).toBeGreaterThan(2);
  await page.keyboard.press('Control+z');
  expect((await lineShape(page, toVare)).count).toBe(2);
  await page.keyboard.press('Control+z');
  expect((await docState(page)).styles['@document']).toBeUndefined();
});

test('indstillingen «lige linjer» gælder nye og importerede diagrammer', async ({ page }) => {
  await openApp(page, 'UML class diagram');
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog
    .getByRole('radiogroup', { name: 'Lines in new diagrams' })
    .getByText('Straight', { exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await importOutline(page, '@startuml\nclass A\nclass B\nA --> B\n@enduml', 'PlantUML (class)');
  await expect(node(page, 'B')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Lines: Straight/ })).toBeVisible();
  expect((await docState(page)).styles['@document']).toEqual({ routing: 'straight' });
});

const MANY = `@startuml\n${Array.from({ length: 151 }, (_, i) => `class C${i}`).join('\n')}\nC0 --> C1\n@enduml`;

test('et stort diagram siger til om lige linjer, og valget huskes efter gem og genåbning', async ({
  page,
}) => {
  await useFallbackFileApi(page);
  await openApp(page, 'UML class diagram');
  await importOutline(page, MANY, 'PlantUML (class)');
  const notice = page.getByRole('status').filter({ hasText: 'more than 150 elements' });
  await expect(notice).toBeVisible();
  await expect(page.getByRole('button', { name: /^Lines: Straight/ })).toBeVisible();
  expect((await docState(page)).styles['@document']).toBeUndefined();

  await notice.getByRole('button', { name: 'Use right angles' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Lines: Right angles/ })).toBeVisible();

  const download = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const path = await (await download).path();
  const saved = await readFile(path);
  expect(JSON.parse(saved.toString('utf8')).styles['@document']).toEqual({ routing: 'orthogonal' });

  // Et nyt, tomt diagram (som igen er automatisk), og så den gemte fil.
  await page.getByRole('button', { name: 'Start page' }).click();
  await welcome(page).getByRole('button', { name: 'UML class diagram', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Lines: Right angles/ })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (
    await chooser
  ).setFiles({ name: 'stor.swerk', mimeType: 'application/json', buffer: saved });
  await expect(page.getByTestId('document-title')).toHaveText('stor.swerk');
  await expect(page.getByRole('button', { name: /^Lines: Right angles/ })).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test('beskeden om lige linjer kan lukkes og vises kun én gang', async ({ page }) => {
  await openApp(page, 'UML class diagram');
  await importOutline(page, MANY, 'PlantUML (class)');
  const notice = page.getByRole('status').filter({ hasText: 'more than 150 elements' });
  await notice.getByRole('button', { name: 'Close the message' }).click();
  await expect(notice).toHaveCount(0);
  // Et valg og fortryd bringer diagrammet tilbage til lige linjer; beskeden kommer ikke igen.
  await chooseLines(page, 'Right angles');
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('button', { name: /^Lines: Straight/ })).toBeVisible();
  await expect(notice).toHaveCount(0);
});
