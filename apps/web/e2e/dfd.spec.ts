// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  docState,
  expectViewportSettled,
  newDocument,
  node,
  openApp,
  useFallbackFileApi as fallbackFileApi,
  welcome,
} from './helpers';
import { dialog as pdfDialog, openFromMenu, readDownload, savePdf, summary } from './pdf-helpers';

const nodes = (page: Page) => page.locator('[data-testid="diagram-node"]');
const port = (page: Page) => page.locator('[data-kind="port"]');
/** Portens node på lærredet (med forbindelsesprikkerne). */
const portNode = (page: Page) => nodes(page).filter({ has: port(page) });
const levels = (page: Page) => page.getByRole('navigation', { name: 'Levels' });
const dropMenu = (page: Page) => page.getByRole('menu', { name: 'New and connect' });

/** Eksporterer SVG eller PNG gennem menuen og dialogen om niveauer; giver den download der starter. */
async function exportFromMenu(
  page: Page,
  format: 'SVG' | 'PNG',
  choice: 'This level' | 'All levels',
) {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: new RegExp(format) }).click();
  const dialog = page.getByRole('dialog', { name: 'Export levels' });
  await dialog.getByRole('radio', { name: choice }).check();
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export', exact: true }).click();
  return pending;
}

async function start(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await newDocument(page, 'Data flow diagram');
  await expect(node(page, 'System')).toBeVisible();
  await expectViewportSettled(page);
}

/** Opretter et element fra værktøjslinjen og navngiver det. */
async function add(page: Page, button: string, name: string) {
  await page.getByRole('button', { name: button, exact: true }).click();
  await page.locator('.dfd-input').fill(name);
  await page.keyboard.press('Enter');
  await expect(node(page, name)).toBeVisible();
  await expectViewportSettled(page);
}

async function centreOf(selector: ReturnType<Page['locator']>) {
  const box = await selector.boundingBox();
  if (!box) throw new Error('mangler boks');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Trækker med musen fra elementets højre prik til et punkt. */
async function drag(page: Page, from: ReturnType<Page['locator']>, to: { x: number; y: number }) {
  await from.hover();
  const start = await centreOf(from.locator('.dmx-connector-right'));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 40, start.y + 10, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

const connect = async (page: Page, from: string, to: string) => {
  const edges = (await docState(page)).edges.length;
  // Markér elementet først: den sidste strøms værktøjslinje kan ligge over prikken.
  await node(page, from).click();
  await drag(page, node(page, from), await centreOf(node(page, to)));
  await expect.poll(async () => (await docState(page)).edges.length).toBe(edges + 1);
};

test('opret og forbind med mus; reglerne giver advarsler og ikke forbud', async ({ page }) => {
  await start(page);
  await add(page, 'New external entity', 'Customer');
  await add(page, 'New data store', 'Orders');
  await expect(node(page, 'System').getByRole('img')).toHaveAccessibleName(/incoming.*outgoing/);

  await connect(page, 'Customer', 'System');
  await connect(page, 'System', 'Customer');
  await expect(node(page, 'System').getByRole('img')).toHaveCount(0);

  await connect(page, 'Customer', 'Orders');
  await expect(
    page.getByRole('img', { name: /external entity cannot read or write/ }),
  ).toBeVisible();

  // Navnet på dataene skrives på strømmen.
  const flow = (await docState(page)).edges[0]?.id ?? '';
  await page.locator(`[data-relation-id="${flow}"] .uml-hit`).dblclick({ force: true });
  await page.getByRole('textbox', { name: 'Data' }).fill('order');
  await page.keyboard.press('Enter');
  await expect(page.locator('.uml-label', { hasText: 'order' })).toBeVisible();
});

test('nedbryd en proces: sti, numre, porte på kanten og fortryd', async ({ page }) => {
  await start(page);
  await add(page, 'New external entity', 'Customer');
  await connect(page, 'Customer', 'System');

  await node(page, 'System').click();
  await page.keyboard.press('Control+ArrowDown');
  await expect(levels(page).getByRole('button')).toHaveText(['Level 0', '0 System']);
  await expect(node(page, 'Customer')).toHaveCount(0);
  await expect(port(page)).toContainText('from Customer');

  await page.keyboard.press('Insert');
  await page.locator('.dfd-input').fill('Take order');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Take order').locator('.dfd-number')).toHaveText('1');
  await expect(port(page)).toHaveAttribute('data-missing', 'true');
  await expectViewportSettled(page);

  await drag(page, portNode(page), await centreOf(node(page, 'Take order')));
  await expect(port(page)).not.toHaveAttribute('data-missing', 'true');

  // Niveau 2: delprocessen nedbrydes igen.
  await node(page, 'Take order').click();
  await page.getByRole('button', { name: 'Open subdiagram' }).click();
  await page.keyboard.press('Insert');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Insert');
  await page.locator('.dfd-input').fill('Check order');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Check order').locator('.dfd-number')).toHaveText('1.1');

  await page.keyboard.press('Control+ArrowUp');
  await expect(node(page, 'Take order')).toHaveAttribute('data-selected', 'true');
  await levels(page).getByRole('button', { name: 'Level 0' }).click();
  await expect(node(page, 'Customer')).toBeVisible();

  // Fortryd viser det niveau, ændringen skete på.
  await page.keyboard.press('Control+z');
  await expect(levels(page).getByRole('button')).toHaveText([
    'Level 0',
    '0 System',
    '1 Take order',
  ]);
  await expect(node(page, 'Check order')).toHaveCount(0);
});

test('slip på tom plads: kun tilladte valg, ét fortryd-trin', async ({ page }) => {
  await start(page);
  await add(page, 'New data store', 'Orders');
  const empty = async (name: string) => {
    const at = await centreOf(node(page, name));
    await drag(page, node(page, name), { x: at.x + 260, y: at.y + 170 });
  };

  await empty('Orders');
  await expect(dropMenu(page).getByRole('menuitem')).toHaveText(['New process']);
  await page.keyboard.press('Escape');
  expect((await docState(page)).nodes).toHaveLength(2);

  await empty('System');
  await expect(dropMenu(page).getByRole('menuitem')).toHaveText([
    'New process',
    'New data store',
    'New external entity',
  ]);
  await dropMenu(page).getByRole('menuitem', { name: 'New external entity' }).click();
  await page.keyboard.press('Enter');
  await expect(nodes(page)).toHaveCount(3);
  expect((await docState(page)).edges).toHaveLength(1);
  await page.keyboard.press('Control+z');
  await expect(nodes(page)).toHaveCount(2);
  expect((await docState(page)).edges).toHaveLength(0);
});

test('notation, Arrangér og eksport af eksemplet fra startsiden', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await fallbackFileApi(page);
  await page.goto('/');
  await welcome(page)
    .getByRole('button', { name: /^Payroll/ })
    .click();
  await expect(node(page, 'Payroll system')).toHaveAttribute('data-node-type', 'dfd.process');
  await expect(page.locator('[data-kind="process"]')).toHaveAttribute('data-notation', 'yourdon');

  await page.getByRole('button', { name: 'Notation' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Gane & Sarson' }).click();
  await expect(page.locator('[data-kind="process"]')).toHaveAttribute(
    'data-notation',
    'gane-sarson',
  );
  await page.getByRole('button', { name: 'Arrange' }).click();

  await page.getByRole('button', { name: 'Export' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Mermaid/ }).click();
  const mermaid = await readFile(await (await pending).path(), 'utf8');
  expect(mermaid).toContain('%% ');
  expect(mermaid).toContain('subgraph');

  const svgPending = await exportFromMenu(page, 'SVG', 'This level');
  const svg = await readFile(await svgPending.path(), 'utf8');
  expect(svg).toContain('Payroll system');

  const pngPending = await exportFromMenu(page, 'PNG', 'This level');
  expect(pngPending.suggestedFilename()).toMatch(/\.png$/);

  await openFromMenu(page, 'PDF…');
  await expect(summary(page)).toContainText('1 page');
});

test('kopier en nedbrudt proces: strømme til kanten og underniveauer følger med', async ({
  page,
}) => {
  await start(page);
  await add(page, 'New external entity', 'Customer');
  await connect(page, 'Customer', 'System');
  await node(page, 'System').click();
  await page.keyboard.press('Control+ArrowDown');
  await page.keyboard.press('Insert');
  await page.locator('.dfd-input').fill('Take order');
  await page.keyboard.press('Enter');
  await drag(page, portNode(page), await centreOf(node(page, 'Take order')));
  await node(page, 'Take order').click();
  await page.getByRole('button', { name: 'Open subdiagram' }).click();
  await page.keyboard.press('Insert');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Insert');
  await page.locator('.dfd-input').fill('Check order');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+ArrowUp');
  await page.keyboard.press('Control+ArrowUp');
  await expectViewportSettled(page);

  // Kopien: processen og alt under den, med strømmen ind fra Customer.
  await node(page, 'System').click();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(node(page, 'System')).toHaveCount(2);
  await expectViewportSettled(page);

  // Kopien har nummer 2; den vælges med klik og åbnes med sit eget underniveau.
  await node(page, 'System')
    .filter({ has: page.locator('.dfd-number', { hasText: /^2$/ }) })
    .click();
  await page.keyboard.press('Control+ArrowDown');
  await expect(levels(page).getByRole('button')).toHaveText(['Level 0', '2 System']);
  await expect(port(page)).toContainText('from Customer');
  await expect(port(page)).not.toHaveAttribute('data-missing', 'true');
  await expect(node(page, 'Take order').locator('.dfd-number')).toHaveText('2.1');
  // Niveau 3 i kopien: delprocessen åbnes, og dens underprocesser er der.
  await node(page, 'Take order').click();
  await page.getByRole('button', { name: 'Open subdiagram' }).click();
  await expect(levels(page).getByRole('button')).toHaveText([
    'Level 0',
    '2 System',
    '2.1 Take order',
  ]);
  await expect(node(page, 'Check order').locator('.dfd-number')).toHaveText('2.1.1');
  await expectViewportSettled(page);

  // Fortryd fjerner kopien igen.
  await levels(page).getByRole('button', { name: 'Level 0' }).click();
  await page.keyboard.press('Control+z');
  await expect(node(page, 'System')).toHaveCount(1);
  await expect(node(page, 'Customer')).toHaveCount(1);
});

test('eksport og PDF af alle niveauer, og af det åbne niveau alene', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await fallbackFileApi(page);
  await page.goto('/');
  await welcome(page)
    .getByRole('button', { name: /^Payroll/ })
    .click();
  await expect(node(page, 'Payroll system')).toBeVisible();

  // Alle niveauer: én fil pr. niveau, pakket i en zip på web. Det øverste niveau og de to underniveauer.
  const zip = await exportFromMenu(page, 'SVG', 'All levels');
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  const text = (await readFile(await zip.path())).toString('latin1');
  for (const number of ['01', '02', '03']) expect(text).toContain(`-${number}-`);
  expect(text).not.toContain('-04-');
  expect(text).toContain('Withhold tax');

  // Det åbne niveau: kun dets elementer ligger i filen.
  await node(page, 'Payroll system').click();
  await page.keyboard.press('Control+ArrowDown');
  await expect(levels(page).getByRole('button')).toHaveText(['Level 0', '0 Payroll system']);
  const open = await exportFromMenu(page, 'SVG', 'This level');
  const inside = await readFile(await open.path(), 'utf8');
  expect(inside).toContain('Record hours');
  expect(inside).not.toContain('Total gross pay');

  // PDF: alle niveauer giver en side pr. niveau med niveauets navn som sidehoved.
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: 'PDF…' }).click();
  await pdfDialog(page).getByRole('radio', { name: 'All levels' }).check();
  await expect(summary(page)).toContainText('3 pages');
  const pdf = await readDownload(await savePdf(page));
  expect(pdf.map((p) => p.text).join(' ')).toContain('Withhold tax');
});
