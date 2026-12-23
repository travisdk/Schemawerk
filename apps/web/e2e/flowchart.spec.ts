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
  useFallbackFileApi as fallbackFiles,
} from './helpers';
import { openExample, openFromMenu, readDownload, savePdf } from './pdf-helpers';

const shapes = (page: Page) => page.locator('[data-node-type="flowchart.shape"]');
const lanes = (page: Page) => page.locator('[data-node-type="flowchart.lane"]');
const textbox = (page: Page) =>
  page.getByRole('main').getByRole('textbox', { name: 'Text', exact: true });

async function type(page: Page, text: string) {
  await expect(textbox(page)).toBeFocused();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(textbox(page)).toHaveCount(0);
  await expectViewportSettled(page);
}

async function shapeMenu(page: Page, item: string | RegExp) {
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

/** Pilene som «fra>til:tekst» med figurernes tekst. */
async function arrows(page: Page) {
  const doc = await docState(page);
  const name = new Map(doc.nodes.map((n) => [n.id, n.text]));
  return doc.edges
    .map((e) => `${name.get(e.source)}>${name.get(e.target)}:${String(e.data.label ?? '')}`)
    .sort();
}

const dataOf = async (page: Page, text: string) =>
  (await docState(page)).nodes.find((n) => n.text === text)?.data ?? {};

async function emptyFlowchart(page: Page) {
  await openApp(page, 'Flowchart');
  await expectViewportSettled(page);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await expect(shapes(page)).toHaveCount(0);
}

type Box = { x: number; y: number; width: number; height: number };

/** Trækker fra midten af `from` til punktet `to` med musen. */
async function drag(page: Page, from: Box, to: { x: number; y: number }) {
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
  await expectViewportSettled(page);
}

async function dragInto(page: Page, text: string, lane: string) {
  const from = await node(page, text).boundingBox();
  const to = await node(page, lane).boundingBox();
  if (!from || !to) throw new Error('mangler positioner');
  await drag(page, from, { x: to.x + to.width / 2, y: to.y + to.height / 2 });
}

/** Er elementet helt inden for banen på skærmen? */
async function inside(page: Page, text: string, lane: string) {
  const a = await node(page, text).boundingBox();
  const b = await node(page, lane).boundingBox();
  if (!a || !b) throw new Error('mangler positioner');
  return (
    a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height
  );
}

test('et forløb bygges med tastatur, menu og mus, med ja og nej på pilene', async ({ page }) => {
  await emptyFlowchart(page);
  await shapeMenu(page, 'Start');
  await type(page, 'Begin');
  await page.keyboard.press('Insert');
  await type(page, 'Read order');
  await shapeMenu(page, 'Decision');
  await type(page, 'Paid?');
  await page.keyboard.press('Insert');
  await type(page, 'Ship');
  await node(page, 'Paid?').click();
  await page.keyboard.press('Insert');
  await type(page, 'Remind');
  // Musen: træk fra prikken på «Remind» tilbage til «Read order».
  await connect(page, 'Remind', 'Read order', 'left');
  expect(await arrows(page)).toEqual([
    'Begin>Read order:',
    'Paid?>Remind:No',
    'Paid?>Ship:Yes',
    'Read order>Paid?:',
    'Remind>Read order:',
  ]);
  await expect(page.getByText('Yes', { exact: true })).toBeVisible();
  await expect(shapes(page)).toHaveCount(5);
  await page.keyboard.press('Control+z');
  expect(await arrows(page)).toHaveLength(4);
  await page.keyboard.press('Control+y');
  expect(await arrows(page)).toHaveLength(5);
});

test('figur, farve, ikon, størrelse, kopier og slet flere', async ({ page }) => {
  await openApp(page, 'Flowchart');
  await expectViewportSettled(page);

  await node(page, 'Step').click({ button: 'right' });
  await page.getByRole('menuitemradio', { name: 'Database', exact: true }).click();
  expect((await dataOf(page, 'Step')).shape).toBe('database');

  await node(page, 'Step').dblclick();
  await type(page, 'Orders');
  await page.getByRole('button', { name: 'Color', exact: true }).click();
  await page.getByRole('button', { name: 'Color: Teal' }).click();
  expect((await dataOf(page, 'Orders')).color).toBe('teal');

  await page.keyboard.press('Alt+i');
  const picker = page.getByRole('dialog', { name: 'Choose icon' });
  // Et dansk søgeord: «kurv» finder indkøbskurven.
  await expect(picker.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('kurv');
  await picker.getByRole('button', { name: 'shopping-cart', exact: true }).click();
  const icon = node(page, 'Orders').locator('[data-icon="lucide:shopping-cart"] svg');
  await expect(icon).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(icon).toHaveCount(0);
  await page.keyboard.press('Control+y');
  await expect(icon).toBeVisible();

  const before = await node(page, 'Orders').boundingBox();
  const handle = await page.locator('[data-resize="se"]').boundingBox();
  if (!before || !handle) throw new Error('mangler håndtag');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 80, handle.y + 50, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => (await node(page, 'Orders').boundingBox())?.width ?? 0)
    .toBeGreaterThan(before.width + 40);

  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(node(page, 'Orders')).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(node(page, 'Orders')).toHaveCount(1);

  await node(page, 'Start').click();
  await node(page, 'End').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Delete');
  await expect(shapes(page)).toHaveCount(2);
});

test('svømmebaner: træk en figur ind og ud, arrangér, og skift retning', async ({ page }) => {
  await emptyFlowchart(page);
  for (const name of ['Sales', 'Stock']) {
    await page.getByRole('button', { name: 'New vertical lane' }).click();
    const box = page.getByRole('textbox', { name: 'Lane name' });
    await expect(box).toBeFocused();
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
    await expectViewportSettled(page);
  }
  await expect(lanes(page)).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'New horizontal lane' })).toBeDisabled();
  await shapeMenu(page, /^Process/);
  await type(page, 'Pack');

  const stock = (await docState(page)).nodes.find((n) => n.text === 'Stock')?.id;
  await dragInto(page, 'Pack', 'Stock');
  expect((await dataOf(page, 'Pack')).lane).toBe(stock);

  // Ud igen: slippes figuren til højre for banerne, hører den ikke til nogen bane.
  const figure = await node(page, 'Pack').boundingBox();
  const lane = await node(page, 'Stock').boundingBox();
  if (!figure || !lane) throw new Error('mangler positioner');
  await drag(page, figure, { x: lane.x + lane.width + figure.width, y: figure.y });
  expect((await dataOf(page, 'Pack')).lane).toBeUndefined();
  await expect.poll(() => inside(page, 'Pack', 'Stock')).toBe(false);
  await dragInto(page, 'Pack', 'Stock');
  expect((await dataOf(page, 'Pack')).lane).toBe(stock);

  for (const action of ['Arrange', 'Arrange left to right']) {
    await page.getByRole('button', { name: action, exact: true }).click();
    await page.getByRole('button', { name: 'Fit', exact: true }).click();
    await expectViewportSettled(page);
    await expect.poll(() => inside(page, 'Pack', 'Stock')).toBe(true);
  }
});

test('gem, åbn igen, PNG og PDF', async ({ page }) => {
  await fallbackFiles(page);
  await openExample(page, 'Flowchart', 'Order to parcel');
  const saving = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const saved = await readFile(await (await saving).path(), 'utf8');
  expect(saved).toContain('"diagramType": "flowchart"');

  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Flowchart', exact: true }).click();
  await expect(node(page, 'Pack items')).toHaveCount(0);
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (
    await chooser
  ).setFiles({
    name: 'orders.swerk',
    mimeType: 'application/json',
    buffer: Buffer.from(saved),
  });
  await expect(node(page, 'Pack items')).toBeVisible();
  await expect(lanes(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const png = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /PNG/ }).click();
  const bytes = await readFile(await (await png).path());
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');

  await openFromMenu(page, 'PDF…');
  const pages = await readDownload(await savePdf(page));
  const text = pages.map((p) => p.text).join(' ');
  for (const word of ['Warehouse', 'Pack items', 'In stock?']) expect(text).toContain(word);
});

test('en importeret Mermaid-tekst med subgraph viser figurer og svømmebane', async ({ page }) => {
  await openApp(page, 'Flowchart');
  await expectViewportSettled(page);
  await importOutline(
    page,
    'flowchart TD\n  subgraph S ["Support"]\n    a["Answer call"] --> b{"Solved?"}\n  end',
    'Mermaid (flowchart)',
  );
  await expect(lanes(page)).toHaveCount(1);
  await expect(node(page, 'Support')).toContainText('Support');
  await expect(node(page, 'Answer call')).toBeVisible();
  await expect(node(page, 'Solved?')).toBeVisible();
  await expect.poll(() => inside(page, 'Answer call', 'Support')).toBe(true);
  await expect.poll(() => inside(page, 'Solved?', 'Support')).toBe(true);
});

test('et nyt trin uden for udsnittet beholder sit tekstfelt, mens der skrives', async ({
  page,
}) => {
  await emptyFlowchart(page);
  await shapeMenu(page, 'Start');
  await type(page, 'Begin');
  // Panorér, så «Begin» står lige over nederste kant: det nye trin ligger så helt uden for udsnittet.
  const canvas = page.getByTestId('canvas');
  const edge = async () => {
    const [a, b] = [await node(page, 'Begin').boundingBox(), await canvas.boundingBox()];
    if (!a || !b) throw new Error('mangler positioner');
    return b.y + b.height - 44 - (a.y + a.height);
  };
  const dy = await edge();
  await page.mouse.move(300, 300);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(300, 300 + dy, { steps: 8 });
  await page.mouse.up({ button: 'middle' });
  await expectViewportSettled(page);
  expect(Math.abs(await edge())).toBeLessThan(6);
  // Lærredet tegner kun det synlige; et felt, der fjernes og oprettes igen, mister det indtastede.
  await page.evaluate(() => {
    const w = window as unknown as { removedInputs: number };
    w.removedInputs = 0;
    new MutationObserver((records) => {
      for (const r of records)
        for (const n of r.removedNodes)
          if (n instanceof Element && (n.matches('input') || n.querySelector('input')))
            w.removedInputs += 1;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.keyboard.press('Insert');
  await expect(textbox(page)).toBeFocused();
  await expectViewportSettled(page);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Next');
  await page.keyboard.press('Enter');
  await expect(textbox(page)).toHaveCount(0);
  await expect(node(page, 'Next')).toBeVisible();
  const removed = await page.evaluate(
    () => (window as unknown as { removedInputs: number }).removedInputs,
  );
  expect(removed).toBe(1);
});
