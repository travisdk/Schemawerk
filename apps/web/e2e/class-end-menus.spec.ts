// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { connect, expectViewportSettled, importOutline, newDocument, openApp } from './helpers';

const edgeData = (page: Page) =>
  page.evaluate(() => {
    const e = window.schemawerk?.store.getState().doc.edges[0];
    return {
      sourceLabel: String(e?.data.sourceLabel ?? ''),
      targetLabel: String(e?.data.targetLabel ?? ''),
    };
  });

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await newDocument(page, 'UML class diagram');
  await importOutline(page, '@startuml\nclass Order\nclass OrderItem\n@enduml', 'PlantUML (class)');
  await expectViewportSettled(page);
  await connect(page, 'Order', 'OrderItem');
});

test('værktøjslinjen har menuer «At Order» og «At OrderItem» med multiplicitet og rolle', async ({
  page,
}) => {
  await page.getByRole('toolbar').getByRole('button', { name: 'At Order', exact: true }).click();
  await page.getByRole('menuitemcheckbox', { name: '1..*' }).click();
  expect(await edgeData(page)).toEqual({ sourceLabel: '1..*', targetLabel: '' });

  await page
    .getByRole('toolbar')
    .getByRole('button', { name: 'At OrderItem', exact: true })
    .click();
  await page.getByRole('menuitemcheckbox', { name: '0..*' }).click();
  expect(await edgeData(page)).toEqual({ sourceLabel: '1..*', targetLabel: '0..*' });

  // Samme valg igen fjerner multipliciteten.
  await page
    .getByRole('toolbar')
    .getByRole('button', { name: 'At OrderItem', exact: true })
    .click();
  await page.getByRole('menuitemcheckbox', { name: '0..*' }).click();
  expect((await edgeData(page)).targetLabel).toBe('');
});

test('«Role…» åbner redigeringsfeltet ved den rigtige ende, og rollen bevares ved nyt valg', async ({
  page,
}) => {
  await page
    .getByRole('toolbar')
    .getByRole('button', { name: 'At OrderItem', exact: true })
    .click();
  await page.getByRole('menuitemcheckbox', { name: 'Role…' }).click();
  const field = page.getByLabel('Multiplicity at OrderItem');
  await expect(field).toBeFocused();
  await field.fill('0..* lines');
  await page.keyboard.press('Enter');
  expect((await edgeData(page)).targetLabel).toBe('0..* lines');

  await page
    .getByRole('toolbar')
    .getByRole('button', { name: 'At OrderItem', exact: true })
    .click();
  await page.getByRole('menuitemcheckbox', { name: '1..*' }).click();
  expect((await edgeData(page)).targetLabel).toBe('1..* lines');
});

test('højreklik på relationen har de samme valg, navngivet efter klasserne', async ({ page }) => {
  const id = await page.evaluate(() => window.schemawerk?.store.getState().doc.edges[0]?.id ?? '');
  const middle = await page
    .locator(`[data-relation-id="${id}"] .uml-line`)
    .evaluate((el: SVGPathElement) => {
      const m = el.getScreenCTM();
      const p = el.getPointAtLength(el.getTotalLength() / 2);
      if (!m) throw new Error('mangler matrix');
      return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
    });
  await page.mouse.click(middle.x, middle.y, { button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu.getByText('At Order', { exact: true })).toBeVisible();
  await expect(menu.getByText('At OrderItem', { exact: true })).toBeVisible();
  await menu.getByRole('menuitemradio', { name: '0..1' }).first().click();
  expect((await edgeData(page)).sourceLabel).toBe('0..1');
});
