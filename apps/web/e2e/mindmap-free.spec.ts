// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { zoomOf } from './er-line-helpers';
import {
  SAMPLE,
  docState,
  expectSelected,
  expectViewportSettled,
  importOutline,
  useFallbackFileApi as fallbackFileApi,
  node,
  openApp,
  typeAndCommit,
} from './helpers';

/** React Flow tabber op til så mange skærmpixel af et træk, før noden begynder at følge musen (nodeDragThreshold). */
const DRAG_THRESHOLD = 4.5;

interface Spot {
  x: number;
  y: number;
}

const boxOf = async (page: Page, text: string) => {
  const box = await node(page, text).boundingBox();
  if (!box) throw new Error(`mangler ${text}`);
  return box;
};

const centerOf = async (page: Page, text: string): Promise<Spot> => {
  const b = await boxOf(page, text);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

/** Trækker med musen fra et punkt til et andet, med et par mellemstop. */
async function dragBetween(page: Page, from: Spot, to: Spot) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(
    from.x + Math.sign(to.x - from.x) * 12,
    from.y + Math.sign(to.y - from.y) * 12,
    {
      steps: 3,
    },
  );
  await page.mouse.move(to.x, to.y, { steps: 14 });
  await page.mouse.up();
}

async function startSample(page: Page) {
  await page.setViewportSize({ width: 1500, height: 950 });
  await fallbackFileApi(page);
  await openApp(page);
  await importOutline(page, SAMPLE);
  await expect(node(page, 'B1')).toBeVisible();
  await expectViewportSettled(page);
}

async function newFreeTopic(page: Page, text: string) {
  await page.getByRole('button', { name: 'Free topic' }).click();
  await typeAndCommit(page, text);
  await expect(node(page, text)).toBeVisible();
  await expectViewportSettled(page);
}

const dataOf = async (page: Page, text: string) =>
  (await docState(page)).nodes.find((n) => n.text === text)?.data ?? {};

const hasParent = async (page: Page, text: string) => {
  const doc = await docState(page);
  const id = doc.nodes.find((n) => n.text === text)?.id;
  return doc.edges.some((e) => e.target === id);
};

const emptyPaneSpot = async (page: Page): Promise<Spot> => {
  const canvas = await page.getByTestId('canvas').boundingBox();
  if (!canvas) throw new Error('mangler lærred');
  return { x: canvas.x + canvas.width - 200, y: canvas.y + canvas.height - 120 };
};

test('et frit emne oprettes, trækkes frit og er med i SVG-eksporten', async ({ page }) => {
  await startSample(page);
  await newFreeTopic(page, 'Løs');
  expect((await dataOf(page, 'Løs')).free).toBe(true);
  expect(await hasParent(page, 'Løs')).toBe(false);

  const before = await boxOf(page, 'Løs');
  const from = await centerOf(page, 'Løs');
  await dragBetween(page, from, { x: from.x - 60, y: from.y + 150 });
  const after = await boxOf(page, 'Løs');
  expect(Math.abs(after.x - (before.x - 60))).toBeLessThan(DRAG_THRESHOLD);
  expect(Math.abs(after.y - (before.y + 150))).toBeLessThan(DRAG_THRESHOLD);
  expect(await hasParent(page, 'Løs')).toBe(false);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(() => window.schemawerk?.exportAs('svg')),
  ]);
  expect(readFileSync((await download.path()) ?? '', 'utf8')).toContain('Løs');
});

test('et frit emne slippes på et emne og hænger i træet; et emne trækkes ud igen', async ({
  page,
}) => {
  await startSample(page);
  await newFreeTopic(page, 'Løs');
  await dragBetween(page, await centerOf(page, 'Løs'), await centerOf(page, 'B'));
  await expect.poll(() => hasParent(page, 'Løs')).toBe(true);
  expect((await dataOf(page, 'Løs')).free).toBeUndefined();
  const b = await boxOf(page, 'B');
  const joined = await boxOf(page, 'Løs');
  expect(Math.abs(joined.x - b.x)).toBeGreaterThan(b.width / 2);

  const spot = await emptyPaneSpot(page);
  const grab = await centerOf(page, 'B1');
  const start = await boxOf(page, 'B1');
  await dragBetween(page, grab, spot);
  await expect.poll(async () => (await dataOf(page, 'B1')).free).toBe(true);
  expect(await hasParent(page, 'B1')).toBe(false);
  const out = await boxOf(page, 'B1');
  expect(Math.abs(out.x - (start.x + spot.x - grab.x))).toBeLessThan(DRAG_THRESHOLD);
  expect(Math.abs(out.y - (start.y + spot.y - grab.y))).toBeLessThan(DRAG_THRESHOLD);
});

test('en hovedgren kan trækkes over på den anden side af roden', async ({ page }) => {
  await startSample(page);
  const root = await boxOf(page, 'Projekt');
  const rightSide = async () => {
    for (const text of ['A', 'B', 'C', 'D']) {
      if ((await boxOf(page, text)).x > root.x + root.width) return text;
    }
    throw new Error('ingen gren til højre');
  };
  const moving = await rightSide();
  const gap = { x: root.x - 30, y: root.y + root.height / 2 };
  await dragBetween(page, await centerOf(page, moving), gap);
  await expect
    .poll(async () => (await boxOf(page, moving)).x + (await boxOf(page, moving)).width)
    .toBeLessThan(root.x);
  expect((await dataOf(page, moving)).side).toBe('left');
  expect(await hasParent(page, moving)).toBe(true);
});

async function chooseLayout(page: Page, name: string) {
  const spot = await emptyPaneSpot(page);
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await page.getByRole('menu', { name: 'Canvas' }).getByRole('menuitemradio', { name }).click();
  await expectViewportSettled(page);
}

test('kun til højre: alle grene ligger til højre for roden, og valget gemmes', async ({ page }) => {
  await startSample(page);
  await chooseLayout(page, 'Right only');
  const root = await boxOf(page, 'Projekt');
  for (const text of ['A', 'B', 'C', 'D', 'A1', 'B1'])
    expect((await boxOf(page, text)).x).toBeGreaterThan(root.x + root.width);
  const rootData = (await docState(page)).nodes[0]?.data;
  expect(rootData?.layout).toBe('right');
  await page.keyboard.press('Control+z');
  await expectViewportSettled(page);
  expect((await boxOf(page, 'B')).x < root.x || (await boxOf(page, 'D')).x < root.x).toBe(true);
});

test('organisationsdiagram: børn under forælderen, piletaster og eksport følger retningen', async ({
  page,
}) => {
  await startSample(page);
  const balanced = await exportedSize(page);
  await chooseLayout(page, 'Org chart');
  const root = await boxOf(page, 'Projekt');
  const a = await boxOf(page, 'A');
  const a1 = await boxOf(page, 'A1');
  expect(a.y).toBeGreaterThan(root.y + root.height);
  expect(a1.y).toBeGreaterThan(a.y + a.height);
  expect(Math.abs(a1.x + a1.width / 2 - (a.x + a.width / 2))).toBeLessThan(a.width + 60);
  expect((await docState(page)).nodes[0]?.data.layout).toBe('org');

  await node(page, 'Projekt').click();
  await page.keyboard.press('ArrowDown');
  const first = await selectedChild(page);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => selectedDepth(page)).toBe(2);
  await page.keyboard.press('ArrowUp');
  await expectSelected(page, first);

  const org = await exportedSize(page);
  expect(org.height / org.width).toBeGreaterThan((balanced.height / balanced.width) * 1.5);
  await zoomOf(page);
});

const selectedChild = async (page: Page) =>
  (await page
    .locator('[data-testid="diagram-node"][data-selected="true"]')
    .getAttribute('data-node-text')) ?? '';

const selectedDepth = async (page: Page) => {
  const doc = await docState(page);
  const text = await selectedChild(page);
  const id = doc.nodes.find((n) => n.text === text)?.id;
  let depth = 0;
  let current = id;
  while (current) {
    const edge = doc.edges.find((e) => e.target === current);
    if (!edge) break;
    depth++;
    current = edge.source;
  }
  return depth;
};

/** Størrelsen på SVG-eksportens tegning (fra viewBox). */
async function exportedSize(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(() => window.schemawerk?.exportAs('svg')),
  ]);
  const svg = readFileSync((await download.path()) ?? '', 'utf8');
  const match = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!match) throw new Error('ingen viewBox');
  return { width: Number(match[1]), height: Number(match[2]) };
}
