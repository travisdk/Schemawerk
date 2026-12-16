// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { customerAndOrder, drawCustomerToOrder } from './er-fk-helpers';
import { chooseLines, firstLineEnds, zoomOf } from './er-line-helpers';
import { connect, docState, expectViewportSettled, newDocument, node, openApp } from './helpers';

const TOLERANCE = 2;

async function twoClasses(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await newDocument(page, 'UML class diagram');
  await page.getByRole('button', { name: 'New class' }).click();
  await page.getByRole('textbox', { name: 'Class name' }).fill('Other');
  await page.keyboard.press('Control+Enter');
  await expect(node(page, 'Other')).toBeVisible();
  await expectViewportSettled(page);
  await connect(page, 'Class', 'Other');
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
}

async function dragBy(page: Page, name: string, dx: number, dy: number) {
  const box = await node(page, name).boundingBox();
  if (!box) throw new Error(`mangler ${name}`);
  const zoom = await zoomOf(page);
  const x = box.x + box.width / 2;
  const y = box.y + 12;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (dx * zoom) / 2, y + (dy * zoom) / 2, { steps: 5 });
  await page.mouse.move(x + dx * zoom, y + dy * zoom, { steps: 5 });
  await page.mouse.up();
  await expectViewportSettled(page);
}

const box = async (page: Page, name: string) => {
  const b = await node(page, name).boundingBox();
  if (!b) throw new Error(`mangler ${name}`);
  return b;
};

for (const lines of ['Right angles', 'Straight'] as const) {
  test(`linjen skifter side, når den anden kasse flyttes over på den anden side (${lines})`, async ({
    page,
  }) => {
    await twoClasses(page);
    await chooseLines(page, lines);
    await expectViewportSettled(page);
    const first = await box(page, 'Class');
    let ends = await firstLineEnds(page);
    expect(Math.abs(ends.source.x - (first.x + first.width))).toBeLessThan(TOLERANCE);

    const other = await box(page, 'Other');
    const zoom = await zoomOf(page);
    await dragBy(page, 'Other', -(other.x - first.x) / zoom - 360, 120);

    const moved = await box(page, 'Class');
    const left = await box(page, 'Other');
    ends = await firstLineEnds(page);
    expect(left.x + left.width).toBeLessThan(moved.x);
    expect(Math.abs(ends.source.x - moved.x)).toBeLessThan(TOLERANCE);
    expect(Math.abs(ends.target.x - (left.x + left.width))).toBeLessThan(TOLERANCE);
  });
}

test('en ende kan trækkes til en anden side, valget gemmes, og «Automatic placement» nulstiller det', async ({
  page,
}) => {
  await twoClasses(page);
  const first = await box(page, 'Class');
  const before = await firstLineEnds(page);
  await page.mouse.click((before.source.x + before.target.x) / 2, before.source.y);
  await expect(page.getByTestId('edge-end-source')).toBeVisible();

  const handle = await page.getByTestId('edge-end-source').boundingBox();
  if (!handle) throw new Error('mangler håndtaget');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(first.x + first.width / 2, first.y - 30, { steps: 8 });
  await expect(page.getByTestId('edge-end-preview')).toBeVisible();
  await page.mouse.up();
  await expectViewportSettled(page);

  const top = await firstLineEnds(page);
  expect(Math.abs(top.source.y - first.y)).toBeLessThan(TOLERANCE);
  expect((await docState(page)).edges[0]?.data.sourceSide).toBe('top');

  // Højreklik på selve linjen, midt på stien; midtpunktet mellem enderne kan ligge inde i en klasse.
  const id = (await docState(page)).edges[0]?.id ?? '';
  const middle = await page
    .locator(`[data-relation-id="${id}"] .uml-line`)
    .evaluate((el: SVGPathElement) => {
      const m = el.getScreenCTM();
      const p = el.getPointAtLength(el.getTotalLength() / 2);
      if (!m) throw new Error('mangler matrix');
      return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
    });
  await page.mouse.click(middle.x, middle.y, { button: 'right' });
  await page.getByRole('menuitem', { name: 'Automatic placement' }).click();
  await expectViewportSettled(page);
  expect((await docState(page)).edges[0]?.data.sourceSide).toBeUndefined();
  const after = await firstLineEnds(page);
  expect(Math.abs(after.source.x - (first.x + first.width))).toBeLessThan(TOLERANCE);
});

async function erSetUp(page: Page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await customerAndOrder(page, ['id: int PK', 'customer_id: int FK', 'date: date']);
  await drawCustomerToOrder(page);
  await expectViewportSettled(page);
}

const rowMiddle = async (page: Page, name: string, index: number) => {
  const row = await node(page, name)
    .locator(`[data-focus="list:attributes:${index}"]`)
    .boundingBox();
  if (!row) throw new Error('mangler rækken');
  return row.y + row.height / 2;
};

test('ER: linjen skifter mellem venstre og højre side og bliver ved den koblede række', async ({
  page,
}) => {
  await erSetUp(page);
  const customer = await box(page, 'Customer');
  const order = await box(page, 'Order');
  const zoom = await zoomOf(page);
  await dragBy(page, 'Order', -(order.x - customer.x) / zoom - 360, 0);

  const c = await box(page, 'Customer');
  const o = await box(page, 'Order');
  const ends = await firstLineEnds(page);
  expect(o.x + o.width).toBeLessThan(c.x);
  expect(Math.abs(ends.source.x - c.x)).toBeLessThan(TOLERANCE);
  expect(Math.abs(ends.target.x - (o.x + o.width))).toBeLessThan(TOLERANCE);
  expect(Math.abs(ends.source.y - (await rowMiddle(page, 'Customer', 0)))).toBeLessThan(TOLERANCE);
  expect(Math.abs(ends.target.y - (await rowMiddle(page, 'Order', 1)))).toBeLessThan(TOLERANCE);
});

test('ER: en ende trækkes kun til venstre eller højre, ved den koblede række', async ({ page }) => {
  await erSetUp(page);
  const customer = await box(page, 'Customer');
  const ends = await firstLineEnds(page);
  await page.mouse.click((ends.source.x + ends.target.x) / 2, ends.source.y + 1);
  const handle = await page.getByTestId('edge-end-source').boundingBox();
  if (!handle) throw new Error('mangler håndtaget');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(customer.x + customer.width / 2, customer.y - 40, { steps: 6 });
  await page.mouse.move(customer.x - 30, customer.y + customer.height / 2, { steps: 6 });
  await page.mouse.up();
  await expectViewportSettled(page);

  const after = await firstLineEnds(page);
  expect((await docState(page)).edges[0]?.data.sourceSide).toBe('left');
  expect(Math.abs(after.source.x - customer.x)).toBeLessThan(TOLERANCE);
  expect(Math.abs(after.source.y - (await rowMiddle(page, 'Customer', 0)))).toBeLessThan(TOLERANCE);
});
