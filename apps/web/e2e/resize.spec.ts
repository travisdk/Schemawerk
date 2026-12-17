// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { connect, expectViewportSettled, newDocument, node, openApp } from './helpers';

const of = (page: Page, type: string) => page.locator(`[data-node-type="${type}"]`).last();

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error('mangler boks');
  return found;
}

async function start(page: Page, type: string) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await newDocument(page, type);
  await expectViewportSettled(page);
}

/** Opretter et element fra værktøjslinjen og vælger det. */
async function add(page: Page, button: string) {
  await page.getByRole('button', { name: button, exact: true }).click();
  if (button === 'New note') {
    await page.getByRole('textbox', { name: 'Note' }).fill('Husk validering');
    await page.keyboard.press('Control+Enter');
  } else await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expectViewportSettled(page);
}

/** Trækker i et håndtag; `release: false` lader musen være nede. */
async function drag(
  page: Page,
  handle: string,
  dx: number,
  dy: number,
  { release = true, key }: { release?: boolean; key?: string } = {},
) {
  const from = await box(page.locator(`[data-resize="${handle}"]`));
  // Siderne har håndtagets firkant en fjerdedel henne; midten er forbindelsesprikken.
  const along = handle.length === 1 ? 0.25 : 0.5;
  const sideways = handle === 'e' || handle === 'w';
  const x = from.x + from.width * (sideways || handle.length === 2 ? 0.5 : along);
  const y = from.y + from.height * (sideways ? along : 0.5);
  await page.mouse.move(x, y);
  if (key) await page.keyboard.down(key);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  if (release) await page.mouse.up();
  if (key) await page.keyboard.up(key);
}

/** Elementerne, hvad der oprettes dem, og hvor mange håndtag de har. */
const CASES = [
  ['Data flow diagram', 'New data store', 'dfd.store', 8],
  ['Data flow diagram', 'New external entity', 'dfd.external', 8],
  ['UML state diagram', 'New state', 'uml.state', 8],
  ['UML use case diagram', 'New use case', 'uml.usecase', 8],
  ['UML use case diagram', 'New actor', 'uml.actor', 8],
  ['UML use case diagram', 'New system boundary', 'uml.system', 8],
  ['UML activity diagram', 'New action', 'uml.action', 8],
  ['UML class diagram', 'New note', 'uml.note', 8],
  ['UML class diagram', 'New class', 'uml.class', 2],
  ['ER diagram', 'New entity', 'er.entity', 2],
] as const;

for (const [type, button, nodeType, handles] of CASES) {
  test(`${nodeType}: skaleres med håndtag og fortrydes i ét trin`, async ({ page }) => {
    await start(page, type);
    await add(page, button);
    const target = of(page, nodeType);
    // Systemgrænsen slipper musen igennem i midten; den vælges ved titlen.
    const before = await box(target);
    await page.mouse.click(
      before.x + before.width / 2,
      before.y + (nodeType === 'uml.system' ? 12 : before.height / 2),
    );
    await expect(page.locator('[data-resize]')).toHaveCount(handles);

    await drag(page, 'e', 96, 0);
    await expect.poll(async () => (await box(target)).width).toBeGreaterThan(before.width + 70);
    const wider = await box(target);
    expect(wider.x).toBeCloseTo(before.x, 0);
    expect(wider.height).toBeCloseTo(before.height, 0);

    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await box(target)).width).toBeCloseTo(before.width, 0);
  });
}

test('en proces-cirkel forbliver rund, og linjerne følger med under trækket', async ({ page }) => {
  await start(page, 'Data flow diagram');
  await add(page, 'New external entity');
  await connect(page, 'System', 'External entity');
  await expectViewportSettled(page);
  const system = node(page, 'System');
  await system.click();
  const before = await box(system);
  const line = page.locator('.uml-line');
  const startOfLine = () =>
    line.evaluate((path: SVGPathElement) => {
      const p = path.getPointAtLength(0).matrixTransform(path.getScreenCTM() ?? undefined);
      return { x: p.x, y: p.y };
    });
  const lineBefore = await startOfLine();

  await drag(page, 'se', 120, 40, { release: false });
  const during = await box(system);
  expect(during.width).toBeGreaterThan(before.width + 80);
  expect(during.height).toBeCloseTo(during.width, 0);
  const lineDuring = await startOfLine();
  expect(Math.hypot(lineDuring.x - lineBefore.x, lineDuring.y - lineBefore.y)).toBeGreaterThan(20);
  await page.mouse.up();
  await expect.poll(async () => (await box(system)).width).toBeCloseTo(during.width, 0);
});

test('Shift bevarer sideforholdet; teksten ombrydes og sætter mindstemålet', async ({ page }) => {
  await start(page, 'UML activity diagram');
  await add(page, 'New action');
  const action = of(page, 'uml.action');
  await action.dblclick();
  await page.locator('textarea, input').first().fill('Godkend den samlede bestilling fra kunden');
  await page.keyboard.press('Enter');
  await expectViewportSettled(page);
  await action.click();
  const before = await box(action);

  await drag(page, 'se', 160, 0, { key: 'Shift' });
  const scaled = await box(action);
  expect(scaled.width).toBeGreaterThan(before.width + 100);
  expect(scaled.width / scaled.height).toBeCloseTo(before.width / before.height, 0);

  // Så lille som muligt: teksten bliver inden i elementet.
  await drag(page, 'se', -900, -900);
  const small = await box(action);
  expect(small.width).toBeLessThan(before.width);
  for (const line of await action.locator('text, .act-action > div > div').all()) {
    const text = await box(line);
    expect(text.x).toBeGreaterThanOrEqual(small.x);
    expect(text.x + text.width).toBeLessThanOrEqual(small.x + small.width);
    expect(text.y + text.height).toBeLessThanOrEqual(small.y + small.height);
  }

  await action.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Automatic size' }).click();
  await expect.poll(async () => (await box(action)).width).toBeCloseTo(before.width, 0);
});

test('en trukket kant snapper til et andet elements kant og viser hjælpelinjen', async ({
  page,
}) => {
  await start(page, 'UML state diagram');
  await add(page, 'New state');
  await add(page, 'New state');
  const [upper, lower] = [
    page.locator('[data-node-type="uml.state"]').first(),
    page.locator('[data-node-type="uml.state"]').last(),
  ];
  const target = await box(upper);
  await lower.click();
  const before = await box(lower);
  const want = target.x + target.width + 140;
  // 3 px ved siden af: kanten skal trækkes på plads.
  await drag(page, 'e', want - (before.x + before.width), 0);
  await upper.click();
  await drag(page, 'e', want + 3 - (target.x + target.width), 0, { release: false });
  await expect(page.getByTestId('snap-guide').first()).toBeVisible();
  await page.mouse.up();
  const [a, b] = [await box(upper), await box(lower)];
  expect(a.x + a.width).toBeCloseTo(b.x + b.width, 0);
});
