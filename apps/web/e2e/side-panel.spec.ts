// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { docState, expectViewportSettled, node, openApp, welcome } from './helpers';

/** Sidepanelet i Flowchart, Arkitekturoversigt og C4: palet, egenskaber, fortryd og sammenfoldning. */

const panel = (page: Page) => page.getByRole('complementary');
const item = (page: Page, name: string) =>
  panel(page).getByRole('group', { name: 'Add' }).getByRole('button', { name, exact: true });
const textField = (page: Page, name: string) =>
  panel(page).getByRole('textbox', { name, exact: true });
const canvas = (page: Page) => page.getByRole('main');

async function fit(page: Page) {
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expectViewportSettled(page);
}

async function boxOf(page: Page, text: string) {
  const box = await node(page, text).boundingBox();
  if (!box) throw new Error(`mangler ${text}`);
  return box;
}

/** Et punkt i lærredet, målt fra øverste venstre hjørne. */
async function onCanvas(page: Page, x: number, y: number) {
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error('mangler lærredet');
  return { x: box.x + x, y: box.y + y };
}

/** Trækker et element fra paletten ud på lærredet med musen. */
async function dragFromPalette(page: Page, name: string, to: { x: number; y: number }) {
  const box = await item(page, name).boundingBox();
  if (!box) throw new Error(`mangler ${name} på paletten`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
  await expectViewportSettled(page);
}

/** Slipper et palet-element midt i et element på lærredet. */
async function dropInto(page: Page, name: string, container: string) {
  const box = await boxOf(page, container);
  await dragFromPalette(page, name, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
}

/** F6 fra lærredet til paletten, Tab hen til punktet og Enter. */
async function addWithKeyboard(page: Page, name: string) {
  await page.keyboard.press('F6');
  await expect(panel(page).locator('[data-pick]').first()).toBeFocused();
  for (let i = 0; i < 40; i++) {
    if (await item(page, name).evaluate((b) => b === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(item(page, name)).toBeFocused();
  await page.keyboard.press('Enter');
  await expectViewportSettled(page);
}

async function nodeData(page: Page, text: string) {
  const found = (await docState(page)).nodes.find((n) => n.text === text);
  return { id: found?.id ?? '', ...found?.data } as Record<string, unknown>;
}

const colour = (page: Page, name: string) =>
  panel(page).getByRole('button', { name: `Colour: ${name}`, exact: true });

/** Markerer to elementer, farver begge, fortryder og gentager. */
async function colourBoth(
  page: Page,
  a: string,
  b: string,
  shown: (text: string) => Promise<void>,
) {
  await node(page, a).click({ position: { x: 12, y: 12 } });
  await node(page, b).click({ position: { x: 12, y: 12 }, modifiers: ['Shift'] });
  await colour(page, 'red').click();
  await shown(a);
  await shown(b);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  expect((await nodeData(page, a)).color).toBeUndefined();
  expect((await nodeData(page, b)).color).toBeUndefined();
  await page.keyboard.press('Control+y');
  await shown(a);
  await shown(b);
}

/** Det autosave, der ligger i IndexedDB lige nu (tomt, hvis intet er gemt endnu). */
function autosaved(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open('schemawerk');
        open.onerror = () => resolve('');
        open.onsuccess = () => {
          const db = open.result;
          const get = db.transaction('autosave').objectStore('autosave').get('current');
          get.onsuccess = () => {
            db.close();
            const raw = typeof get.result === 'string' ? get.result : '';
            resolve(raw ? (JSON.parse(raw) as { document: string }).document : '');
          };
        };
      }),
  );
}

/** Folder sammen med knappen, åbner med genvejen og tjekker, at valget huskes. */
async function collapseAndRemember(page: Page) {
  const width = (await canvas(page).boundingBox())?.width ?? 0;
  await panel(page).getByRole('button', { name: 'Hide panel' }).click();
  await expect(panel(page).getByRole('group', { name: 'Add' })).toHaveCount(0);
  await expect.poll(async () => (await canvas(page).boundingBox())?.width).toBeGreaterThan(width);
  // Appen åbner diagrammet igen efter genindlæsning, når autosave har den seneste ændring.
  await expect.poll(() => autosaved(page)).toMatch(/"color":\s*"red"/);
  await page.reload();
  await expect(panel(page).getByRole('button', { name: 'Show panel' })).toBeVisible();
  await expect(panel(page).getByRole('group', { name: 'Add' })).toHaveCount(0);
  await page.keyboard.press('Alt+b');
  await expect(panel(page).getByRole('group', { name: 'Add' })).toBeVisible();
  await expect(panel(page).locator('[data-pick]').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Alt+b');
  await expect(panel(page).getByRole('group', { name: 'Add' })).toHaveCount(0);
  await panel(page).getByRole('button', { name: 'Show panel' }).click();
  await expect(panel(page).getByRole('group', { name: 'Add' })).toBeVisible();
}

test('Flowchart: figurer og svømmebane fra paletten, egenskaber i panelet', async ({ page }) => {
  await openApp(page, 'Flowchart');
  await expectViewportSettled(page);
  const lanes = page.locator('[data-node-type="flowchart.lane"]');

  await dragFromPalette(page, 'Document', await onCanvas(page, 150, 200));
  await expect(node(page, 'Document')).toBeVisible();
  await addWithKeyboard(page, 'Swimlane');
  await expect(lanes).toHaveCount(1);
  await expect(node(page, 'Lane 1')).toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('Escape');
  await fit(page);
  await dropInto(page, 'Database', 'Lane 1');
  const lane = (await nodeData(page, 'Lane 1')).id;
  expect((await nodeData(page, 'Database')).lane).toBe(lane);

  await addWithKeyboard(page, 'Decision');
  await expect(node(page, 'Condition?').last()).toBeVisible();

  // Tekst, figurtype og ikon i panelet; indtastningen er ét fortryd-trin.
  await fit(page);
  await node(page, 'Document').click();
  await textField(page, 'Text').fill('');
  await textField(page, 'Text').pressSequentially('Send invoice');
  await expect(node(page, 'Send invoice')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect(node(page, 'Document')).toBeVisible();
  await page.keyboard.press('Control+y');
  await panel(page).getByRole('combobox', { name: 'Shape' }).selectOption('manual-input');
  await expect(node(page, 'Send invoice').locator('[data-shape="manual-input"]')).toBeVisible();
  await panel(page).getByRole('button', { name: 'Choose icon…' }).click();
  const icons = page.getByRole('dialog', { name: 'Choose icon' });
  await icons.getByRole('searchbox').fill('mail');
  await icons.getByRole('button', { name: 'mail', exact: true }).click();
  await expect(node(page, 'Send invoice').locator('[data-icon="lucide:mail"] svg')).toBeVisible();

  await colourBoth(page, 'Send invoice', 'Database', (text) =>
    expect(node(page, text).locator('[data-color="red"]')).toBeVisible(),
  );
  await collapseAndRemember(page);
});

test('Arkitekturoversigt: komponent, person og zone fra paletten', async ({ page }) => {
  await openApp(page, 'Architecture overview');
  await expectViewportSettled(page);

  await dragFromPalette(page, 'Zone', await onCanvas(page, 120, 150));
  await expect(node(page, 'Zone')).toBeVisible();
  await fit(page);
  await dropInto(page, 'Person', 'Zone');
  expect((await nodeData(page, 'Person')).zone).toBe((await nodeData(page, 'Zone')).id);

  await addWithKeyboard(page, 'Component');
  await expect(page.locator('[data-node-type="arch.component"]')).toHaveCount(2);
  await expect(page.locator('[data-node-type="arch.component"][data-selected="true"]')).toHaveCount(
    1,
  );
  await textField(page, 'Name').fill('Webshop');
  await textField(page, 'Description').fill('Sells things');
  await expect(node(page, 'Webshop')).toContainText('Sells things');

  await fit(page);
  await node(page, 'Zone').click({ position: { x: 20, y: 12 } });
  await textField(page, 'Name').fill('Cloud');
  await expect(node(page, 'Cloud')).toBeVisible();

  await colourBoth(page, 'Webshop', 'Person', (text) =>
    expect(node(page, text).locator('[data-color="red"]')).toBeVisible(),
  );
  await collapseAndRemember(page);
});

test('C4: paletten følger niveauet, og der tilføjes og redigeres i panelet', async ({ page }) => {
  await openApp(page, 'C4 model');
  await expectViewportSettled(page);

  // Komponenten er grå på systemkonteksten og forklarer hvorfor; et klik tilføjer intet.
  const component = item(page, 'Component');
  await expect(component).toBeDisabled();
  await expect(component).toHaveAccessibleDescription(
    'Components can only be added inside a container',
  );
  await component.click({ force: true });
  await expect(page.locator('[data-node-type="c4.component"]')).toHaveCount(0);
  await expect(item(page, 'System boundary')).toBeDisabled();

  await dragFromPalette(page, 'Enterprise boundary', await onCanvas(page, 120, 150));
  await expect(node(page, 'Boundary')).toBeVisible();
  await fit(page);
  await dropInto(page, 'Person', 'Boundary');
  expect((await nodeData(page, 'Person')).zone).toBe((await nodeData(page, 'Boundary')).id);

  await addWithKeyboard(page, 'Software system');
  await expect(page.locator('[data-node-type="c4.system"]')).toHaveCount(2);
  await textField(page, 'Name').fill('Billing');
  await textField(page, 'Description').fill('Sends invoices');
  await panel(page).getByRole('checkbox', { name: 'External' }).check();
  await expect(node(page, 'Billing')).toContainText('Sends invoices');
  await expect(node(page, 'Billing').locator('[data-external="true"]')).toBeVisible();

  await fit(page);
  await colourBoth(page, 'Billing', 'Person', (text) =>
    expect(node(page, text).locator('[data-color="red"]')).toBeVisible(),
  );
  await collapseAndRemember(page);
});

test('C4: en afledt relation viser i panelet, hvor den kommer fra', async ({ page }) => {
  await page.goto('/');
  await welcome(page)
    .getByRole('region', { name: 'Examples' })
    .getByRole('group', { name: 'C4 model' })
    .getByRole('button', { name: 'Booking system (C4)', exact: true })
    .click();
  await expect(node(page, 'Booking system')).toBeVisible();
  await expectViewportSettled(page);

  const line = page.locator('[data-derived]').first().locator('.uml-line');
  const at = await line.evaluate((el: SVGPathElement) => {
    const p = el.getPointAtLength(el.getTotalLength() * 0.3);
    const screen = new DOMPoint(p.x, p.y).matrixTransform(el.getScreenCTM() ?? undefined);
    return { x: screen.x, y: screen.y };
  });
  await page.mouse.click(at.x, at.y);
  await expect(panel(page)).toContainText('Books rooms using');
  await expect(panel(page).getByRole('textbox')).toHaveCount(0);
  await panel(page)
    .getByRole('button', { name: /^Go to / })
    .first()
    .click();
  await expectViewportSettled(page);
  // Kilden er markeret på sit eget niveau og kan redigeres dér.
  await expect(textField(page, 'Description')).toHaveValue(/Books rooms using/);
});
