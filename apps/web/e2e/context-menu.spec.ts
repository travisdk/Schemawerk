// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import {
  SAMPLE,
  docState,
  expectOutline,
  importOutline,
  node,
  openApp,
  stableBox,
} from './helpers';

const canvasMenu = (page: Page) => page.getByRole('menu', { name: 'Lærred' });
const elementMenu = (page: Page) => page.getByRole('menu', { name: 'Element' });

async function startClass(page: Page) {
  await openApp(page, 'UML-klassediagram');
  await importOutline(
    page,
    '@startuml\nclass Kunde\nclass Ordre\nKunde --> Ordre\n@enduml',
    'PlantUML (klasse)',
  );
  await expect(node(page, 'Ordre')).toBeVisible();
}

/** Et tomt punkt på lærredet (under klasserne). */
async function emptySpot(page: Page) {
  const canvas = await page.getByTestId('canvas').boundingBox();
  if (!canvas) throw new Error('mangler lærred');
  return { x: canvas.x + 160, y: canvas.y + canvas.height - 160 };
}

test('højreklik på lærredet: ny klasse der hvor der blev klikket', async ({ page }) => {
  await startClass(page);
  const spot = await emptySpot(page);
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  const menu = canvasMenu(page);
  await expect(menu).toBeVisible();
  for (const label of ['Ny klasse', 'Ny note', 'Arrangér', 'Markér alt', 'Tilpas til skærm'])
    await expect(menu.getByRole('menuitem', { name: label })).toBeVisible();
  // Første punkt har fokus; Escape lukker.
  await expect(menu.getByRole('menuitem', { name: 'Ny klasse' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await canvasMenu(page).getByRole('menuitem', { name: 'Ny klasse' }).click();
  await expect(page.getByRole('textbox', { name: 'Klassenavn' })).toBeFocused();
  await page.keyboard.type('Vare');
  await page.keyboard.press('Control+Enter');
  const box = await stableBox(node(page, 'Vare'));
  // Klassen er centreret ved klikket (inden for gitterets afrunding).
  expect(Math.abs(box.x + box.width / 2 - spot.x)).toBeLessThan(20);
  expect(Math.abs(box.y + box.height / 2 - spot.y)).toBeLessThan(20);
  // Oprettelse, placering og navn er ét undo-trin.
  await page.keyboard.press('Control+z');
  expect((await docState(page)).nodes.map((n) => n.text)).not.toContain('Vare');
});

test('højreklik på en klasse: dupliker, kopiér + indsæt her, og slet', async ({ page }) => {
  await startClass(page);
  await node(page, 'Kunde').click({ button: 'right' });
  const menu = elementMenu(page);
  for (const label of ['Redigér', 'Klip', 'Kopiér', 'Dupliker', 'Slet'])
    await expect(menu.getByRole('menuitem', { name: label })).toBeVisible();
  await expect(page.locator('[data-node-text="Kunde"][data-selected="true"]')).toHaveCount(1);
  await menu.getByRole('menuitem', { name: 'Dupliker' }).click();
  await expect.poll(async () => (await docState(page)).nodes.length).toBe(3);

  // Kopiér Ordre, og indsæt det der hvor der højreklikkes.
  await node(page, 'Ordre').click({ button: 'right' });
  await elementMenu(page).getByRole('menuitem', { name: 'Kopiér' }).click();
  const spot = await emptySpot(page);
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await canvasMenu(page).getByRole('menuitem', { name: 'Indsæt her' }).click();
  await expect.poll(async () => (await docState(page)).nodes.length).toBe(4);
  const pasted = page.locator('[data-node-text="Ordre"][data-selected="true"]');
  const box = await stableBox(pasted);
  expect(Math.abs(box.x - spot.x)).toBeLessThan(20);
  expect(Math.abs(box.y - spot.y)).toBeLessThan(20);

  // Redigér åbner formularen; Slet fjerner klassen.
  await node(page, 'Ordre').first().click({ button: 'right' });
  await elementMenu(page).getByRole('menuitem', { name: 'Redigér' }).click();
  await expect(page.getByRole('textbox', { name: 'Klassenavn' })).toBeFocused();
  await page.keyboard.press('Escape');
  await pasted.click({ button: 'right' });
  await elementMenu(page).getByRole('menuitem', { name: 'Slet' }).click();
  expect((await docState(page)).nodes).toHaveLength(3);
});

test('højreklik på en relation: skift type og redigér tekst', async ({ page }) => {
  await startClass(page);
  const edgeId = (await docState(page)).edges[0]?.id ?? '';
  const hit = await page.locator(`[data-relation-id="${edgeId}"] .uml-hit`).boundingBox();
  if (!hit) throw new Error('mangler relation');
  await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2, { button: 'right' });
  const menu = elementMenu(page);
  await expect(menu.getByRole('menuitemradio', { name: 'Rettet association' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await menu.getByRole('menuitemradio', { name: 'Komposition' }).click();
  expect((await docState(page)).edges[0]?.type).toBe('uml.composition');

  await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2, { button: 'right' });
  await elementMenu(page).getByRole('menuitem', { name: 'Redigér tekst' }).click();
  await expect(page.getByLabel('Relationens navn')).toBeFocused();
});

test('flere markerede: menuen sletter dem alle; tastaturet åbner menuen (Shift+F10)', async ({
  page,
}) => {
  await startClass(page);
  await node(page, 'Kunde').click();
  await node(page, 'Ordre').click({ modifiers: ['Shift'] });
  await node(page, 'Ordre').click({ button: 'right' });
  // Højreklik på et markeret element bevarer flervalget.
  await expect(page.locator('[data-selected="true"][data-testid="diagram-node"]')).toHaveCount(2);
  await expect(elementMenu(page).getByRole('menuitem', { name: 'Redigér' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.keyboard.press('Shift+F10');
  const menu = elementMenu(page);
  await expect(menu).toBeVisible();
  await page.keyboard.press('End');
  await expect(menu.getByRole('menuitem', { name: 'Slet 2 elementer' })).toBeFocused();
  await page.keyboard.press('Enter');
  const doc = await docState(page);
  expect(doc.nodes).toHaveLength(0);
  expect(doc.edges).toHaveLength(0);
});

test('mind map: højreklik på et emne giver emnets handlinger', async ({ page }) => {
  await openApp(page);
  await importOutline(page, SAMPLE);
  await node(page, 'B').click({ button: 'right' });
  const menu = elementMenu(page);
  for (const label of ['Redigér', 'Underemne', 'Søskende', 'Slet'])
    await expect(menu.getByRole('menuitem', { name: label })).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Underemne' }).click();
  await page.keyboard.type('B2');
  await page.keyboard.press('Enter');
  await expectOutline(page, SAMPLE.replace('  - B1\n', '  - B1\n  - B2\n'));
});
