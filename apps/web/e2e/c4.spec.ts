// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  connect,
  expectViewportSettled,
  node,
  openApp,
  useFallbackFileApi as fallbackFileApi,
  welcome,
} from './helpers';
import { dialog, openFromMenu, readDownload, savePdf, summary } from './pdf-helpers';

const nameField = (page: Page) => page.getByRole('main').getByRole('textbox', { name: 'Name' });
const levels = (page: Page) => page.getByRole('navigation', { name: 'Levels' });

async function start(page: Page) {
  await fallbackFileApi(page);
  await openApp(page, 'C4 model');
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

/** Højreklik på et tomt sted på lærredet og vælg et menupunkt. */
async function fromCanvas(page: Page, item: string) {
  await page.locator('.react-flow__pane').click({ button: 'right', position: { x: 700, y: 500 } });
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

test('personer og systemer med mus og tastatur, forbundet med en beskrevet relation', async ({
  page,
}) => {
  await start(page);
  // Det første system er der fra start; det omdøbes med F2.
  await node(page, 'Software system').click();
  await page.keyboard.press('F2');
  await name(page, 'Webshop');

  // Musen: en person fra lærredets menu.
  await fromCanvas(page, 'New person');
  await name(page, 'Kunde');

  // Tastaturet: Insert laver det standardelement, der hører til niveauet (her et system).
  await node(page, 'Webshop').click();
  await page.keyboard.press('Insert');
  await name(page, 'Betaling');

  await connect(page, 'Kunde', 'Webshop');
  await expect
    .poll(
      async () => await page.evaluate(() => window.schemawerk?.store.getState().doc.edges.length),
    )
    .toBe(1);

  // Relationen: beskrivelse og teknologi på én linje, «beskrivelse [teknologi]».
  await page.keyboard.press('F2');
  await page.keyboard.type('Bruger [HTTPS]');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Bruger [HTTPS]', { exact: true })).toBeVisible();
});

test('dobbeltklik åbner containere, og brødsmulerne fører tilbage', async ({ page }) => {
  await start(page);
  await node(page, 'Software system').click();
  await page.keyboard.press('F2');
  await name(page, 'Webshop');

  await node(page, 'Webshop').dblclick();
  // Et dobbeltklik på et system åbner det; det opretter ikke et nyt element på lærredet.
  await expect(node(page, 'Container')).toHaveCount(0);
  await expect(levels(page).getByRole('button', { name: 'Webshop' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  // På containerniveauet laver Insert en container inde i systemet.
  await page.keyboard.press('Insert');
  await name(page, 'Webapp');
  await fromCanvas(page, 'New container');
  await name(page, 'Database');

  await levels(page).getByRole('button', { name: 'System context' }).click();
  await expect(levels(page).getByRole('button', { name: 'System context' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(node(page, 'Webapp')).toHaveCount(0);
  await expect(node(page, 'Webshop')).toBeVisible();
});

test('et grågjort menupunkt forklarer hvorfor en komponent ikke kan oprettes her', async ({
  page,
}) => {
  await start(page);
  // Oprettelserne er i gruppen «Add» i værktøjslinjen; her er komponenten grå med en forklaring.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const component = page.getByRole('menuitem', { name: 'New component', exact: true });
  await expect(component).toBeDisabled();
  await expect(component).toContainText('Components can only be added inside a container');
  await expect(page.getByRole('menuitem', { name: 'New boundary', exact: true })).toBeEnabled();
});

const icons = (page: Page) => page.getByRole('dialog', { name: 'Choose icon' });

test('ikon med dansk søgning, forklaring, fortryd og gem og åbn igen, og PNG-eksport', async ({
  page,
}) => {
  await start(page);
  await node(page, 'Software system').click();
  await page.keyboard.press('F2');
  await name(page, 'Webshop');
  await fromCanvas(page, 'New person');
  await name(page, 'Kunde');

  // Tastaturet: Alt+I åbner ikonvælgeren, og det danske ord «kurv» finder indkøbskurven.
  await node(page, 'Webshop').click();
  await page.keyboard.press('Alt+i');
  await expect(icons(page).getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('kurv');
  await icons(page).getByRole('button', { name: 'shopping-cart', exact: true }).click();
  await expect(
    node(page, 'Webshop').locator('[data-icon="lucide:shopping-cart"] svg'),
  ).toBeVisible();

  // Forklaringen slås til og fra i værktøjslinjen; den er en del af dokumentet.
  await page.getByRole('button', { name: 'Legend', exact: true }).click();
  await expect(page.getByTestId('c4-legend')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('c4-legend')).toHaveCount(0);
  await page.keyboard.press('Control+y');
  await expect(page.getByTestId('c4-legend')).toBeVisible();

  // Gem, og åbn filen i et nyt diagram.
  const saving = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const saved = await readFile(await (await saving).path(), 'utf8');
  expect(saved).toContain('"lucide:shopping-cart"');
  expect(saved).toContain('"legend": true');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'C4 model', exact: true }).click();
  await expect(node(page, 'Kunde')).toHaveCount(0);
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (
    await chooser
  ).setFiles({
    name: 'c4.swerk',
    mimeType: 'application/json',
    buffer: Buffer.from(saved),
  });
  await expect(
    node(page, 'Webshop').locator('[data-icon="lucide:shopping-cart"] svg'),
  ).toBeVisible();
  await expect(page.getByTestId('c4-legend')).toBeVisible();

  // PNG-eksporten af det åbne niveau (systemkonteksten).
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('menuitem', { name: /PNG/ }).click();
  const levels = page.getByRole('dialog', { name: 'Export levels' });
  await expect(levels.getByRole('radio', { name: 'This level' })).toBeChecked();
  const png = page.waitForEvent('download');
  await levels.getByRole('button', { name: 'Export', exact: true }).click();
  const bytes = await readFile(await (await png).path());
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');
});

test('containerform, containergrænse, tastaturet op og ned, og et navn følger alle niveauer', async ({
  page,
}) => {
  await start(page);
  await node(page, 'Software system').click();
  await page.keyboard.press('F2');
  await name(page, 'Webshop');

  // Tastaturet: Ctrl+ned går ned i systemet, og Insert laver en container.
  await page.keyboard.press('Control+ArrowDown');
  await expect(levels(page).getByRole('button', { name: 'Webshop' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.keyboard.press('Insert');
  await name(page, 'Lager');

  // Containerformen vælges i værktøjslinjens Shape-menu: en database.
  await page.getByRole('button', { name: 'Shape', exact: true }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Database', exact: true }).click();
  await expect(node(page, 'Lager').locator('.c4-box[data-shape="database"]')).toBeVisible();

  // En containergrænse fra menuen «Add»: den er tilladt på containerniveauet.
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: 'New boundary', exact: true }).click();
  await name(page, 'Datalag');
  await expect(page.locator('[data-boundary="system"]')).toBeVisible();

  // Ctrl+op går tilbage, og navnet ændres med F2 på systemet: det vises også på systemkonteksten.
  await page.keyboard.press('Control+ArrowUp');
  await expect(levels(page).getByRole('button', { name: 'Webshop' })).toHaveCount(0);
  await node(page, 'Webshop').click();
  await page.keyboard.press('F2');
  await page.keyboard.type('Netbutik');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Netbutik')).toBeVisible();
  await page.keyboard.press('Control+ArrowDown');
  await expect(levels(page).getByRole('button', { name: 'Netbutik' })).toBeVisible();
});

test('PDF med alle niveauer: én side pr. niveau', async ({ page }) => {
  await fallbackFileApi(page);
  await page.goto('/');
  await welcome(page)
    .getByRole('region', { name: 'Examples' })
    .getByRole('group', { name: 'C4 model' })
    .getByRole('button', { name: 'Webshop (C4)', exact: true })
    .click();
  await expect(node(page, 'Webshop')).toBeVisible();
  await openFromMenu(page, 'PDF…');
  await dialog(page).getByRole('radio', { name: 'All levels', exact: true }).check();
  // Systemkonteksten, webshoppen og de fire containere (hver kan åbnes til komponenter).
  await expect(summary(page)).toContainText('6 pages');
  const pages = await readDownload(await savePdf(page));
  expect(pages[0]?.text).toContain('Webshop');
});

/** Elementets rektangel på skærmen (i sidens koordinater). */
async function rectOf(locator: ReturnType<Page['locator']>) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('elementet har ingen position på skærmen');
  return box;
}

const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('webshoppen: Betaling ligger uden for webshop-grænsen, både på systemniveauet og containerniveauet', async ({
  page,
}) => {
  await page.goto('/');
  await welcome(page)
    .getByRole('region', { name: 'Examples' })
    .getByRole('group', { name: 'C4 model' })
    .getByRole('button', { name: 'Webshop (C4)', exact: true })
    .click();
  await expect(node(page, 'Webshop')).toBeVisible();
  await expectViewportSettled(page);

  const payment = node(page, 'Payment');
  expect(overlaps(await rectOf(payment), await rectOf(node(page, 'Webshop')))).toBe(false);

  await node(page, 'Webshop').dblclick();
  await expectViewportSettled(page);
  const frame = page.locator('[data-boundary="system"]');
  await expect(frame).toBeVisible();
  expect(overlaps(await rectOf(payment), await rectOf(frame))).toBe(false);
});
