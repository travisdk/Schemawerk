// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Locator } from '@playwright/test';
import {
  connect,
  expectViewportSettled,
  importOutline,
  newDocument,
  node,
  openApp,
  stableBox,
} from './helpers';

const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function close(page: Parameters<typeof openApp>[0]) {
  await openApp(page);
  await newDocument(page, 'UML class diagram');
  await importOutline(page, '@startuml\nclass Order\nclass Customer\n@enduml', 'PlantUML (class)');
  await expectViewportSettled(page);
  await connect(page, 'Order', 'Customer');
}

/** Trækker Customer helt hen under Order, så linjen kun er et lille stykke lang, og markerer linjen. */
async function dragTogether(page: Parameters<typeof openApp>[0]) {
  const order = await stableBox(node(page, 'Order'));
  const customer = await stableBox(node(page, 'Customer'));
  const from = { x: customer.x + customer.width / 2, y: customer.y + 12 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(order.x + order.width / 2, order.y + order.height + 40, { steps: 10 });
  await page.mouse.up();
  await expectViewportSettled(page);
  const id = await page.evaluate(() => window.schemawerk?.store.getState().doc.edges[0]?.id ?? '');
  const middle = await page
    .locator(`[data-relation-id="${id}"] .uml-line`)
    .evaluate((el: SVGPathElement) => {
      const m = el.getScreenCTM();
      const p = el.getPointAtLength(el.getTotalLength() / 2);
      if (!m) throw new Error('mangler matrix');
      return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
    });
  await page.mouse.click(middle.x, middle.y);
}

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('ingen boks');
  return box;
};

test('redigeringsfeltet dækker hverken klasserne eller linjens ender, når klasserne står tæt', async ({
  page,
}) => {
  await close(page);
  await dragTogether(page);
  await page.keyboard.press('F2');
  const form = page.locator('.uml-label-form');
  await expect(form).toBeVisible();
  await expectViewportSettled(page);
  const f = await boxOf(form);
  for (const name of ['Order', 'Customer']) {
    const n = await stableBox(node(page, name));
    expect(overlaps(f, n), `formularen dækker ${name}`).toBe(false);
  }
  await page.keyboard.press('Escape');
});

test('multiplicitetstekster ved enderne på en kort linje dækker hverken hinanden eller klasserne', async ({
  page,
}) => {
  await close(page);
  await page.keyboard.press('F2');
  await page.locator('.uml-label-form').getByLabel('Multiplicity at Order').fill('0..*');
  await page.locator('.uml-label-form').getByLabel('Multiplicity at Customer').fill('1..*');
  await page.keyboard.press('Enter');
  await dragTogether(page);
  await expectViewportSettled(page);
  const texts = page.locator('.uml-label-layer text');
  const boxes = await texts.evaluateAll((els) =>
    els
      .filter((el) => el.textContent?.trim())
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, text: el.textContent ?? '' };
      }),
  );
  expect(boxes.length).toBeGreaterThanOrEqual(2);
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1)) expect(overlaps(a, b), `${a.text} / ${b.text}`).toBe(false);
  for (const name of ['Order', 'Customer']) {
    const n = await stableBox(node(page, name));
    for (const a of boxes) expect(overlaps(a, n), `${a.text} dækker ${name}`).toBe(false);
  }
});

test('Product og OrderItem side om side med 200 px imellem: dobbeltklik giver et felt uden om begge', async ({
  page,
}) => {
  await openApp(page);
  await newDocument(page, 'UML class diagram');
  await importOutline(
    page,
    '@startuml\nclass Product {\n+name: string\n+unit_price: money\n}\nclass OrderItem {\n+quantity: int\n}\n@enduml',
    'PlantUML (class)',
  );
  await expectViewportSettled(page);
  await connect(page, 'Product', 'OrderItem');
  const product = await stableBox(node(page, 'Product'));
  const item = await stableBox(node(page, 'OrderItem'));
  await page.mouse.move(item.x + item.width / 2, item.y + 12);
  await page.mouse.down();
  await page.mouse.move(product.x + product.width + 200 + item.width / 2, product.y + 12, {
    steps: 10,
  });
  await page.mouse.up();
  await expectViewportSettled(page);
  const id = await page.evaluate(() => window.schemawerk?.store.getState().doc.edges[0]?.id ?? '');
  const middle = await page
    .locator(`[data-relation-id="${id}"] .uml-line`)
    .evaluate((el: SVGPathElement) => {
      const m = el.getScreenCTM();
      const p = el.getPointAtLength(el.getTotalLength() / 2);
      if (!m) throw new Error('mangler matrix');
      return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
    });
  await page.mouse.dblclick(middle.x, middle.y);
  const form = page.locator('.uml-label-form');
  await expect(form).toBeVisible();
  await expectViewportSettled(page);
  const f = await boxOf(form);
  for (const name of ['Product', 'OrderItem']) {
    const n = await stableBox(node(page, name));
    expect(overlaps(f, n), `formularen dækker ${name}`).toBe(false);
  }
  await page.keyboard.press('Escape');
});
