// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { fillEntity } from './er-fk-helpers';
import { connect, docState, expectViewportSettled, node, openApp } from './helpers';

/** Højst så mange px (i diagrammets egne pixels, uden zoom) må linjens ende ligge fra rækkens midte. */
const TOLERANCE = 2;

async function buildDiagram(page: Page) {
  await openApp(page, 'ER diagram');
  await node(page, 'Entity').dblclick();
  await fillEntity(page, 'Order', ['customer_id: int FK', 'date: date']);
  await page.getByRole('button', { name: 'New entity' }).click();
  await fillEntity(page, 'OrderLine', [
    'id: int PK',
    'order_id: int FK',
    'product_id: int FK',
    'quantity: int',
    'item_price: decimal(10,2)',
  ]);
  await page.getByRole('button', { name: 'New entity' }).click();
  await fillEntity(page, 'Product', ['id: int PK', 'name: string', 'unit_price: decimal(10,2)']);
  await connect(page, 'Order', 'OrderLine');
  await connect(page, 'Product', 'OrderLine', 'left');
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
}

async function chooseLines(page: Page, name: 'Straight' | 'Right angles') {
  await page.getByRole('button', { name: /^Lines: / }).click();
  await page.getByRole('menuitemradio', { name }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^Lines: ${name}`) })).toBeVisible();
}

const zoomOf = (page: Page) =>
  page
    .locator('.react-flow__viewport')
    .evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);

/** Rækkens lodrette midte på skærmen: kolonnen med nummeret `index` i entiteten. */
async function rowCenter(page: Page, entity: string, index: number) {
  const row = node(page, entity).locator(`[data-focus="list:attributes:${index}"]`);
  const box = await row.boundingBox();
  if (!box) throw new Error(`mangler rækken ${entity}#${index}`);
  return box.y + box.height / 2;
}

/** Linjens to ender på skærmen (kilde og mål). */
async function lineEnds(page: Page, edgeId: string) {
  return page.locator(`[data-relation-id="${edgeId}"] .uml-line`).evaluate((el: SVGPathElement) => {
    const m = el.getScreenCTM();
    if (!m) throw new Error('mangler matrix');
    const at = (length: number) => {
      const p = el.getPointAtLength(length);
      return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
    };
    return { source: at(0), target: at(el.getTotalLength()) };
  });
}

/** Hvilken række hver ende af relationen hører til: [entitet, kolonnenummer] for kilde og mål. */
const EXPECTED = [
  { from: ['Order', 0], to: ['OrderLine', 1] },
  { from: ['Product', 0], to: ['OrderLine', 2] },
] as const;

async function expectEndsOnRows(page: Page) {
  const doc = await docState(page);
  const zoom = await zoomOf(page);
  for (const { from, to } of EXPECTED) {
    const edge = doc.edges.find(
      (e) =>
        e.source === doc.nodes.find((n) => n.text === from[0])?.id &&
        e.target === doc.nodes.find((n) => n.text === to[0])?.id,
    );
    if (!edge) throw new Error(`mangler relationen ${from[0]} → ${to[0]}`);
    const ends = await lineEnds(page, edge.id);
    const source = (await rowCenter(page, from[0], from[1])) - ends.source.y;
    const target = (await rowCenter(page, to[0], to[1])) - ends.target.y;
    expect(
      Math.abs(source) / zoom,
      `${from[0]}.række ${from[1]} (zoom ${zoom.toFixed(2)})`,
    ).toBeLessThanOrEqual(TOLERANCE);
    expect(
      Math.abs(target) / zoom,
      `${to[0]}.række ${to[1]} (zoom ${zoom.toFixed(2)})`,
    ).toBeLessThanOrEqual(TOLERANCE);
  }
}

for (const lines of ['Right angles', 'Straight'] as const) {
  test(`linjens ender ligger på rækkens midte, ved flere zoomniveauer (${lines})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await buildDiagram(page);
    await chooseLines(page, lines);
    await expectViewportSettled(page);
    await page.getByRole('button', { name: 'Fit', exact: true }).click();
    await expectViewportSettled(page);
    await expectEndsOnRows(page);

    // Hvert klik venter på, at udsnittet står stille: ellers afhænger slutzoom af belastningen.
    for (const [button, steps] of [
      ['Zoom out', 3],
      ['Zoom out', 3],
      ['Zoom in', 6],
      ['Zoom in', 2],
    ] as const) {
      for (let i = 0; i < steps; i++) {
        await page.getByRole('button', { name: button }).click();
        await expectViewportSettled(page);
      }
      await expectEndsOnRows(page);
    }
  });
}
