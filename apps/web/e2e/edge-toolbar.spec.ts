// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { docState, expectViewportSettled, newDocument, node, openApp, welcome } from './helpers';

const toolbar = (page: Page) => page.locator('.uml-edge-tools');

/** Alt værktøjslinjen ikke må dække: prikker, elementer, tekster og andre klikbare ting. */
const covered = (page: Page) =>
  toolbar(page)
    .first()
    .evaluate((tools) => {
      const mine = tools.getBoundingClientRect();
      const selector = [
        '.dmx-connector',
        '.react-flow__node:not(.dmx-pass-through)',
        '.react-flow__node .dmx-hit',
        '.react-flow__edges text',
        '.uml-mult-slot',
      ].join(',');
      return [...document.querySelectorAll(selector)].flatMap((el) => {
        const r = el.getBoundingClientRect();
        const x = Math.min(mine.right, r.right) - Math.max(mine.left, r.left);
        const y = Math.min(mine.bottom, r.bottom) - Math.max(mine.top, r.top);
        return x > 1 && y > 1 ? [`${el.getAttribute('class')} «${el.textContent?.trim()}»`] : [];
      });
    });

test('lige efter en strøm er tegnet, kan der trækkes fra alle prikker', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await newDocument(page, 'Data flow diagram');
  await page.getByRole('button', { name: 'New external entity', exact: true }).click();
  await page.locator('.dfd-input').fill('Customer');
  await page.keyboard.press('Enter');
  await expectViewportSettled(page);

  const from = node(page, 'Customer');
  await from.hover();
  const handle = await from.locator('.dmx-connector-left').boundingBox();
  const to = await node(page, 'System').boundingBox();
  if (!handle || !to) throw new Error('mangler bokse');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width * 0.8, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await docState(page)).edges.length).toBe(1);
  await expect(toolbar(page)).toBeVisible();
  expect(await covered(page)).toEqual([]);
});

const EXAMPLES = [
  /^Payroll/,
  /^Library system/,
  /^Café/,
  /^Door/,
  /^Order processing/,
  /^Library database/,
];

for (const name of EXAMPLES) {
  test(`værktøjslinjen dækker intet i eksemplet ${name.source.slice(1)}`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto('/');
    await welcome(page).getByRole('button', { name }).first().click();
    await expectViewportSettled(page);
    const relations = page.locator('[data-testid="relation"]');
    await expect(relations.first()).toBeAttached();
    const failures: string[] = [];
    for (const id of (await docState(page)).edges.map((e) => e.id)) {
      // Markeringen sættes direkte; linjer kan ligge oven i hinanden og er svære at ramme enkeltvis.
      await page.evaluate((edge) => window.schemawerk?.store.getState().select(edge), id);
      if ((await toolbar(page).count()) === 0) continue;
      failures.push(...(await covered(page)).map((what) => `${id}: ${what}`));
    }
    expect(failures).toEqual([]);
  });
}
