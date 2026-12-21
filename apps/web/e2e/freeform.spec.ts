// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  connect,
  docState,
  expectViewportSettled,
  idOf,
  node,
  useFallbackFileApi as fallbackFiles,
  welcome,
} from './helpers';
import { openFromMenu, readDownload, savePdf } from './pdf-helpers';

const textbox = (page: Page) => page.getByRole('textbox', { name: 'Text', exact: true });
const palette = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Shapes' }).getByRole('button', { name, exact: true });
const lines = (page: Page) => page.locator('[data-testid="free-line"]');
const field = (page: Page, name: string) => page.getByRole('textbox', { name });

async function openFreeform(page: Page) {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/');
  await welcome(page).getByRole('button', { name: 'Freeform diagram', exact: true }).click();
  await expect(palette(page, 'Rectangle')).toBeVisible();
  await expectViewportSettled(page);
}

async function write(page: Page, text: string) {
  await expect(textbox(page)).toBeFocused();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(textbox(page)).toHaveCount(0);
  await expectViewportSettled(page);
}

/** Trækker en figur fra paletten ud på lærredet med musen, og skriver teksten. */
async function dropShape(page: Page, name: string, at: { x: number; y: number }, text: string) {
  const box = await palette(page, name).boundingBox();
  if (!box) throw new Error('paletten mangler');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y, { steps: 10 });
  await page.mouse.up();
  await write(page, text);
}

const dataOf = async (page: Page, text: string) =>
  (await docState(page)).nodes.find((n) => n.text === text)?.data ?? {};

const menu = async (page: Page, group: string, item: string) => {
  await page.getByRole('button', { name: group, exact: true }).click();
  await page.getByRole('menuitem', { name: new RegExp(`^${item}( |$)`) }).click();
};

async function centre(page: Page, text: string) {
  const b = await node(page, text).boundingBox();
  if (!b) throw new Error(`${text} mangler`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b };
}

test('figurer fra paletten, en tekstboks, en buet stiplet linje med tekst og en fri farve', async ({
  page,
}) => {
  await openFreeform(page);
  await dropShape(page, 'Rectangle', { x: 560, y: 260 }, 'Alpha');
  await dropShape(page, 'Ellipse', { x: 960, y: 260 }, 'Beta');
  await page.keyboard.press('Alt+t');
  await write(page, 'Note');
  expect((await dataOf(page, 'Note')).shape).toBe('text');
  expect((await dataOf(page, 'Beta')).shape).toBe('ellipse');

  await connect(page, 'Alpha', 'Beta');
  await expect(lines(page)).toHaveCount(1);
  // Linjen er markeret: form og pilespidser vælges i panelet.
  await page.getByLabel('Shape of line').selectOption('curved');
  await page.getByLabel('Line style').selectOption('dashed');
  await page.getByLabel('Start end').selectOption('arrow');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Text on line' })).toBeFocused();
  await page.keyboard.type('Flow');
  await page.keyboard.press('Enter');

  const edge = (await docState(page)).edges[0];
  expect(edge?.data).toMatchObject({
    kind: 'curved',
    dash: 'dashed',
    sourceEnd: 'arrow',
    label: 'Flow',
  });
  await expect(lines(page)).toHaveAttribute('data-dash', 'dashed');
  await expect(lines(page).locator('.ff-end')).toHaveCount(2);
  await expect(lines(page).locator('.ff-stroke')).toHaveCSS('stroke-dasharray', /\d/);
  await expect(lines(page).locator('.ff-line-label')).toHaveText('Flow');

  // Fyldfarve: en fri farve fra hex-feltet, og den huskes i diagrammet.
  await node(page, 'Alpha').click();
  await field(page, 'Fill: Hex colour').fill('#ff8800');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Alpha').locator('.ff-fill').first()).toHaveCSS(
    'fill',
    'rgb(255, 136, 0)',
  );
  expect((await docState(page)).styles['@document']?.recent).toEqual(['#ff8800']);

  // Kopiér udseendet fra Alpha og indsæt det på Beta.
  await menu(page, 'Appearance', 'Copy appearance');
  await node(page, 'Beta').click();
  await menu(page, 'Appearance', 'Paste appearance');
  await expect(node(page, 'Beta').locator('.ff-fill').first()).toHaveCSS(
    'fill',
    'rgb(255, 136, 0)',
  );
  expect((await dataOf(page, 'Beta')).fill).toBe('#ff8800');
});

/** De figurer, der er lagt ud som A, B og C, i forskellige højder og med forskellige bredder. */
async function three(page: Page) {
  await dropShape(page, 'Rectangle', { x: 520, y: 200 }, 'A');
  await dropShape(page, 'Rectangle', { x: 700, y: 360 }, 'B');
  await dropShape(page, 'Rectangle', { x: 960, y: 560 }, 'C');
}

const xy = async (page: Page, text: string) => {
  const d = await dataOf(page, text);
  return { x: d.x as number, y: d.y as number };
};

async function dragNode(page: Page, text: string, dx: number, dy: number) {
  const c = await centre(page, text);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 10 });
  await page.mouse.up();
  await expectViewportSettled(page);
}

test('grupper flyttes som én, og dobbeltklik går ind i gruppen', async ({ page }) => {
  await openFreeform(page);
  await three(page);
  await node(page, 'A').click();
  await node(page, 'B').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+g');
  expect((await dataOf(page, 'A')).group).toBeTruthy();
  expect((await dataOf(page, 'A')).group).toBe((await dataOf(page, 'B')).group);
  expect((await dataOf(page, 'C')).group).toBeUndefined();

  const [a, b] = [await xy(page, 'A'), await xy(page, 'B')];
  await page.mouse.click(1250, 700);
  await dragNode(page, 'A', 96, 48);
  const [a2, b2] = [await xy(page, 'A'), await xy(page, 'B')];
  expect(a2.x - a.x).toBeGreaterThan(40);
  expect({ x: b2.x - b.x, y: b2.y - b.y }).toEqual({ x: a2.x - a.x, y: a2.y - a.y });

  // Et klik markerer hele gruppen; dobbeltklik går ind i den og markerer kun ét element.
  await node(page, 'A').click();
  await expect(page.locator('[data-testid="diagram-node"][data-selected="true"]')).toHaveCount(2);
  await node(page, 'B').dblclick();
  await expect(page.locator('[data-testid="diagram-node"][data-selected="true"]')).toHaveCount(1);
  await expect(textbox(page)).toHaveCount(0);

  await page.keyboard.press('Control+Shift+g');
  expect((await dataOf(page, 'A')).group).toBeUndefined();
  expect((await dataOf(page, 'B')).group).toBeUndefined();
});

test('et låst element kan hverken trækkes, skaleres eller slettes, og låses op fra kontekstmenuen', async ({
  page,
}) => {
  await openFreeform(page);
  await three(page);
  await node(page, 'B').click();
  await page.keyboard.press('Control+l');
  await expect(node(page, 'B').locator('.ff-lock')).toBeVisible();
  const before = await xy(page, 'B');
  await dragNode(page, 'B', 120, 80);
  expect(await xy(page, 'B')).toEqual(before);
  await expect(page.locator('[data-resize="se"]')).toHaveCount(0);
  await page.keyboard.press('Delete');
  await expect(node(page, 'B')).toHaveCount(1);

  await node(page, 'B').click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Unlock/ }).click();
  await expect(node(page, 'B').locator('.ff-lock')).toHaveCount(0);
  await dragNode(page, 'B', 120, 80);
  expect((await xy(page, 'B')).x).toBeGreaterThan(before.x);
  await page.keyboard.press('Delete');
  await expect(node(page, 'B')).toHaveCount(0);
});

test('justér til venstre, fordel lodret, og send et element bagerst', async ({ page }) => {
  await openFreeform(page);
  await three(page);
  await page.keyboard.press('Control+a');
  await menu(page, 'Align and distribute', 'Align left');
  const xs = await Promise.all(['A', 'B', 'C'].map(async (n) => (await xy(page, n)).x));
  expect(new Set(xs).size).toBe(1);

  await menu(page, 'Align and distribute', 'Distribute vertically');
  const [a, b, c] = [await centre(page, 'A'), await centre(page, 'B'), await centre(page, 'C')];
  const gaps = [b.box.y - (a.box.y + a.box.height), c.box.y - (b.box.y + b.box.height)] as const;
  expect(Math.abs(gaps[0] - gaps[1])).toBeLessThan(2);

  // To elementer oven på hinanden: det sidst tilføjede ligger forrest; send det bagerst.
  await page.mouse.click(1250, 760);
  await dragNode(page, 'C', 0, -(c.box.y - a.box.y));
  const [boxA, boxC] = await Promise.all([
    node(page, 'A').boundingBox(),
    node(page, 'C').boundingBox(),
  ]);
  if (!boxA || !boxC) throw new Error('mangler positioner');
  // Midten af det område, hvor de to ligger oven på hinanden.
  const overlap = {
    x: (Math.max(boxA.x, boxC.x) + Math.min(boxA.x + boxA.width, boxC.x + boxC.width)) / 2,
    y: (Math.max(boxA.y, boxC.y) + Math.min(boxA.y + boxA.height, boxC.y + boxC.height)) / 2,
  };
  await node(page, 'C').click({ position: { x: 6, y: boxC.height - 6 } });
  const topAt = async () =>
    page.evaluate(
      ([x, y]) =>
        document
          .elementsFromPoint(x as number, y as number)
          .find((e) => e.closest('[data-testid="diagram-node"]'))
          ?.closest('[data-testid="diagram-node"]')
          ?.getAttribute('data-node-text'),
      [overlap.x, overlap.y],
    );
  expect(await topAt()).toBe('C');
  await page.keyboard.press('Control+Shift+[');
  expect(await topAt()).toBe('A');
  expect((await docState(page)).nodes[0]?.text).toBe('C');
  await page.keyboard.press('Control+z');
  expect(await topAt()).toBe('C');
});

test('et ikon fra en dansk søgning, fortryd og gentag', async ({ page }) => {
  await openFreeform(page);
  await palette(page, 'Icon').click();
  const picker = page.getByRole('dialog', { name: 'Choose icon' });
  await expect(picker.getByRole('searchbox')).toBeFocused();
  // Et dansk søgeord: «kurv» finder indkøbskurven.
  await page.keyboard.type('kurv');
  await picker.getByRole('button', { name: 'shopping-cart', exact: true }).click();
  const icon = page.locator('.ff-icon-node[data-icon="lucide:shopping-cart"] svg');
  await expect(icon).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(icon).toHaveCount(0);
  await page.keyboard.press('Control+y');
  await expect(icon).toBeVisible();

  // Ikonet kan skaleres med håndtaget og er kvadratisk.
  const before = await page.locator('.ff-icon-node').boundingBox();
  const handle = await page.locator('[data-resize="se"]').boundingBox();
  if (!before || !handle) throw new Error('mangler positioner');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 80, handle.y + 80, { steps: 8 });
  await page.mouse.up();
  await expectViewportSettled(page);
  const after = await page.locator('.ff-icon-node').boundingBox();
  expect(after?.width).toBeGreaterThan(before.width + 30);
  expect(Math.abs((after?.width ?? 0) - (after?.height ?? 0))).toBeLessThan(2);
});

test('gem og åbn igen, og eksportér til SVG og PDF', async ({ page }) => {
  await fallbackFiles(page);
  await openFreeform(page);
  await dropShape(page, 'Rectangle', { x: 560, y: 260 }, 'Alpha');
  await dropShape(page, 'Ellipse', { x: 960, y: 260 }, 'Beta');
  await connect(page, 'Alpha', 'Beta');
  await page.getByLabel('Line style').selectOption('dotted');
  await page.getByLabel('Opacity').fill('0.5');
  await node(page, 'Alpha').click();
  await field(page, 'Fill: Hex colour').fill('#336699');
  await page.keyboard.press('Enter');
  // Genvejene virker ikke, mens et tekstfelt har fokus: klik på det tomme lærred først.
  await page.mouse.click(1250, 700);

  const saving = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const saved = await readFile(await (await saving).path(), 'utf8');
  expect(saved).toContain('"diagramType": "freeform"');

  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Freeform diagram', exact: true }).click();
  await expect(node(page, 'Alpha')).toHaveCount(0);
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Control+o');
  await (
    await chooser
  ).setFiles({ name: 'free.swerk', mimeType: 'application/json', buffer: Buffer.from(saved) });
  await expect(node(page, 'Alpha')).toBeVisible();
  await expect(node(page, 'Beta')).toBeVisible();
  await expect(lines(page)).toHaveAttribute('data-dash', 'dotted');
  expect((await dataOf(page, 'Alpha')).fill).toBe('#336699');

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const svg = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  const markup = await readFile(await (await svg).path(), 'utf8');
  expect(markup).toContain('#336699');
  expect(markup).toContain('stroke-dasharray');
  expect(markup).toContain('opacity="0.5"');
  expect(markup).toContain('data-edge');

  await openFromMenu(page, 'PDF…');
  const pages = await readDownload(await savePdf(page));
  const text = pages.map((p) => p.text).join(' ');
  for (const word of ['Alpha', 'Beta']) expect(text).toContain(word);
});

test('linjens ender og knækpunkter kan trækkes', async ({ page }) => {
  await openFreeform(page);
  await dropShape(page, 'Rectangle', { x: 560, y: 260 }, 'Alpha');
  await dropShape(page, 'Ellipse', { x: 960, y: 260 }, 'Beta');
  await connect(page, 'Alpha', 'Beta');
  const target = page.getByTestId('line-handle-target');
  await expect(target).toBeVisible();
  const handleDrag = async (id: string, to: { x: number; y: number }) => {
    const h = await page.getByTestId(`line-handle-${id}`).boundingBox();
    if (!h) throw new Error(`håndtag ${id} mangler`);
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();
  };
  const edge = async () => (await docState(page)).edges[0];
  const nodes = async () => (await docState(page)).nodes;

  // Enden slippes på tomt lærred: linjen står så frit, med et usynligt punkt som ende.
  const alpha = await idOf(page, 'Alpha');
  const beta = await idOf(page, 'Beta');
  await handleDrag('target', { x: 1000, y: 560 });
  await expect.poll(async () => (await edge())?.target).not.toBe(beta);
  expect((await nodes()).filter((n) => n.type === 'freeform.point')).toHaveLength(1);
  expect((await edge())?.source).toBe(alpha);

  // Og trækkes tilbage på Beta: linjen er forbundet igen, og det frie punkt er væk.
  const b = await centre(page, 'Beta');
  await handleDrag('target', { x: b.x, y: b.box.y + 4 });
  await expect.poll(async () => (await edge())?.target).toBe(beta);
  expect((await nodes()).filter((n) => n.type === 'freeform.point')).toHaveLength(0);
  expect((await edge())?.data.targetAt).toBeTruthy();

  // Et midtpunkt trækkes ud til et knækpunkt, som kan flyttes og fjernes igen.
  await handleDrag('add:0', { x: 800, y: 480 });
  await expect.poll(async () => (await edge())?.data.via).toHaveLength(1);
  const first = ((await edge())?.data.via as { x: number; y: number }[])[0];
  await handleDrag('via:0', { x: 760, y: 520 });
  await expect
    .poll(async () => ((await edge())?.data.via as { x: number; y: number }[])[0])
    .not.toEqual(first);
  await page.getByTestId('line-handle-via:0').dblclick();
  await expect.poll(async () => (await edge())?.data.via).toBeUndefined();
});

test('et billede sættes på en figur, vises og følger med i SVG-filen', async ({ page }) => {
  await fallbackFiles(page);
  await openFreeform(page);
  await dropShape(page, 'Rectangle', { x: 760, y: 360 }, 'Photo');
  const chooser = page.waitForEvent('filechooser');
  await node(page, 'Photo').click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Add image/ }).click();
  await (
    await chooser
  ).setFiles({
    name: 'box.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="#336699"/></svg>',
    ),
  });
  const image = node(page, 'Photo').locator('img.ff-image');
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((e) => (e as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const svg = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  expect(await readFile(await (await svg).path(), 'utf8')).toContain('data:image/svg+xml;base64,');
  await page.keyboard.press('Control+z');
  await expect(image).toHaveCount(0);
});
