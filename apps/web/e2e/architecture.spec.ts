// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  connect,
  docState,
  expectViewportSettled,
  importOutline,
  node,
  openApp,
  useFallbackFileApi as fallbackFileApi,
} from './helpers';
import { openFromMenu, readDownload, savePdf, summary } from './pdf-helpers';

const icons = (page: Page) => page.getByRole('dialog', { name: 'Choose icon' });
const nameField = (page: Page) => page.getByRole('main').getByRole('textbox', { name: 'Name' });

async function start(page: Page) {
  await fallbackFileApi(page);
  await openApp(page, 'Architecture overview');
  await expectViewportSettled(page);
}

/** Navngiver det element, der lige er oprettet, med tastaturet. */
async function name(page: Page, text: string) {
  await expect(nameField(page)).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(node(page, text)).toBeVisible();
  await expectViewportSettled(page);
}

async function centre(page: Page, text: string) {
  const box = await node(page, text).boundingBox();
  if (!box) throw new Error(`mangler ${text}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 16 });
  await page.mouse.up();
}

const zoneOfText = async (page: Page, text: string) =>
  (await docState(page)).nodes.find((n) => n.text === text)?.data.zone;

test('opret, vælg ikon på dansk, zone, forbindelse, fortryd, gem, åbn og eksportér', async ({
  page,
}) => {
  await start(page);
  // Sidepanelet foldes sammen: trækkene nedenfor forudsætter, at den nye zone lander på fri plads.
  await page.getByRole('button', { name: 'Hide panel' }).click();
  await node(page, 'Component').dblclick();
  await nameField(page).fill('Webshop');
  await page
    .getByRole('main')
    .getByRole('textbox', { name: 'Description (optional)' })
    .fill('Sælger varer');
  await nameField(page).press('Enter');
  await expect(node(page, 'Webshop')).toContainText('Sælger varer');

  // Tastaturet: Insert laver en ny komponent, Alt+I åbner ikonvælgeren.
  await page.keyboard.press('Insert');
  await name(page, 'Lager');
  await page.keyboard.press('Alt+i');
  await expect(icons(page).getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('lager');
  const warehouse = icons(page).getByRole('button', { name: 'warehouse', exact: true });
  await expect(warehouse).toBeVisible();
  // Pil ned går til gitteret; piletasterne finder ikonet, og Enter vælger det.
  await page.keyboard.press('ArrowDown');
  for (let i = 0; i < 8; i++) {
    if (await warehouse.evaluate((b) => b === document.activeElement)) break;
    await page.keyboard.press('ArrowRight');
  }
  await expect(warehouse).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(icons(page)).toBeHidden();
  await expect(node(page, 'Lager').locator('[data-icon="lucide:warehouse"] svg')).toBeVisible();

  // Musen: søg «database» og klik på ikonet.
  await page.getByRole('button', { name: 'New component with icon…' }).click();
  await icons(page).getByRole('searchbox').fill('database');
  await icons(page).getByRole('button', { name: 'database', exact: true }).click();
  await expect(page.locator('[data-icon="lucide:database"] svg')).toBeVisible();
  await page.keyboard.press('F2');
  await nameField(page).fill('Kunder');
  await nameField(page).press('Enter');
  await expect(node(page, 'Kunder')).toBeVisible();

  // Zone og træk ind og ud.
  await page.locator('.react-flow__pane').click({ position: { x: 30, y: 30 } });
  await page.getByRole('button', { name: 'New zone' }).click();
  await name(page, 'I skyen');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expectViewportSettled(page);
  const inside = await centre(page, 'I skyen');
  const outside = await centre(page, 'Lager');
  await drag(page, outside, inside);
  await expect.poll(() => zoneOfText(page, 'Lager')).toBeTruthy();
  await expectViewportSettled(page);
  await drag(page, await centre(page, 'Lager'), outside);
  await expect.poll(() => zoneOfText(page, 'Lager')).toBeUndefined();
  await page.keyboard.press('Control+z');
  await expect.poll(() => zoneOfText(page, 'Lager')).toBeTruthy();
  await page.keyboard.press('Control+y');
  await expect.poll(() => zoneOfText(page, 'Lager')).toBeUndefined();

  // Forbind og skriv på pilen.
  await page.getByRole('button', { name: 'Arrange' }).click();
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expectViewportSettled(page);
  await connect(page, 'Webshop', 'Lager');
  await expect.poll(async () => (await docState(page)).edges.length).toBe(1);
  await page.keyboard.press('F2');
  await page.keyboard.type('Bestiller');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Bestiller', { exact: true })).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(page.getByText('Bestiller', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Control+y');
  await expect(page.getByText('Bestiller', { exact: true })).toBeVisible();

  // Gem, ryd og åbn igen.
  const saving = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const file = await (await saving).path();
  const saved = await readFile(file, 'utf8');
  expect(saved).toContain('"lucide:warehouse"');
  expect(saved).not.toContain('<path');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Architecture overview', exact: true }).click();
  await expect(node(page, 'Webshop')).toHaveCount(0);
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (
    await chooser
  ).setFiles({
    name: 'arkitektur.swerk',
    mimeType: 'application/json',
    buffer: Buffer.from(saved),
  });
  await expect(node(page, 'Webshop')).toContainText('Sælger varer');
  await expect(node(page, 'Lager').locator('[data-icon="lucide:warehouse"] svg')).toBeVisible();

  // PNG og PDF.
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const png = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /PNG/ }).click();
  const bytes = await readFile(await (await png).path());
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');
  await openFromMenu(page, 'PDF…');
  await expect(summary(page)).toContainText('1 page');
  const pages = await readDownload(await savePdf(page));
  expect(pages[0]?.text).toContain('Webshop');
  expect(pages[0]?.text).toContain('Bestiller');
});

test('SVG-eksporten tegner ikonerne som vektorer, og farver vælges fra et fast sæt', async ({
  page,
}) => {
  await start(page);
  await node(page, 'Component').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Choose icon…' }).click();
  await icons(page).getByRole('searchbox').fill('sky');
  await expect(icons(page).getByRole('button', { name: 'cloud', exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(node(page, 'Component').locator('[data-icon^="lucide:cloud"] svg')).toBeVisible();
  await page.getByRole('button', { name: 'Color', exact: true }).click();
  await page.getByRole('button', { name: 'Color: Green' }).click();
  await expect(node(page, 'Component').locator('[data-color="green"]')).toBeVisible();

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  const svg = await readFile(await (await pending).path(), 'utf8');
  expect(svg).toContain('viewBox="0 0 24 24"');
  expect(svg).not.toContain('stroke-dasharray="3 3"');
});

test('kopiér og indsæt flere markerede, og slet dem igen', async ({ page }) => {
  await start(page);
  await node(page, 'Component').click();
  await page.keyboard.press('Insert');
  await name(page, 'Betaling');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(page.locator('[data-testid="diagram-node"]')).toHaveCount(4);
  await page.keyboard.press('Delete');
  await expect(page.locator('[data-testid="diagram-node"]')).toHaveCount(2);
});

test('importér Mermaid architecture-beta og eksportér igen med advarsler', async ({ page }) => {
  await start(page);
  const source = [
    'architecture-beta',
    '    group sky(cloud)[Sky]',
    '    service db(database)[Kunder] in sky',
    '    service web(server)[Butik]',
    '    web:R --> L:db',
  ].join('\n');
  await importOutline(page, source, 'Mermaid (architecture-beta)');
  await expect(node(page, 'Kunder').locator('[data-icon="lucide:database"] svg')).toBeVisible();
  await expect.poll(() => zoneOfText(page, 'Kunder')).toBeTruthy();
  await expectViewportSettled(page);

  // Tekst på en pil kan architecture-beta ikke vise; det siges ved eksporten.
  await page.locator('[data-relation-id] .uml-line').first().dblclick({ force: true });
  await page.keyboard.type('Henter');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Henter', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Mermaid/ }).click();
  const text = await readFile(await (await pending).path(), 'utf8');
  expect(text).toContain('architecture-beta');
  expect(text).toContain('service s1(database)[Kunder] in g1');
  await expect(page.getByText(/has no edge text/)).toBeVisible();
});
