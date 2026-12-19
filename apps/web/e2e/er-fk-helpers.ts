// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, type Page } from '@playwright/test';
import { connect, expectViewportSettled, node, openApp } from './helpers';

export const entityForm = (page: Page) => page.getByRole('group', { name: 'Entity' });

/** Udfylder entitetsformularen som brugeren: navn, derefter attributterne én ad gangen med Enter imellem. */
export async function fillEntity(page: Page, name: string, attributes: readonly string[]) {
  const form = entityForm(page);
  await form.getByRole('textbox', { name: 'Entity name' }).fill(name);
  // Lærredet panorerer hen til en ny entitet; et klik undervejs rammer ved siden af knappen.
  await expectViewportSettled(page);
  for (const [i, line] of attributes.entries()) {
    if (i === 0) await form.getByRole('button', { name: 'Add attribute' }).click();
    else await page.keyboard.press('Enter');
    await page.keyboard.type(line);
  }
  await page.keyboard.press('Control+Enter');
  await expect(form).toHaveCount(0);
}

/** New → ER diagram, og Customer og Order som i brugerens forløb (Customer er den første, standard-entiteten). */
export async function customerAndOrder(page: Page, order: readonly string[]) {
  await openApp(page, 'ER diagram');
  await node(page, 'Entity').dblclick();
  await fillEntity(page, 'Customer', ['name: string NN']);
  await page.getByRole('button', { name: 'New entity' }).click();
  await fillEntity(page, 'Order', order);
}

/** Trækker relationen fra Customer (eller en omdøbt) til Order med musen. */
export async function drawCustomerToOrder(page: Page, customer = 'Customer') {
  await connect(page, customer, 'Order');
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
}

/** Midten af relationslinjen i skærmkoordinater, hvor brugeren klikker for at vælge den. */
export async function pointOnLine(page: Page, index = 0) {
  const path = page.locator('.react-flow__edge path').nth(index);
  return path.evaluate((el: SVGPathElement) => {
    const at = el.getPointAtLength(el.getTotalLength() * 0.5);
    const m = el.getScreenCTM();
    if (!m) throw new Error('mangler matrix');
    return { x: at.x * m.a + at.y * m.c + m.e, y: at.x * m.b + at.y * m.d + m.f };
  });
}

/** Markerer relationen ved at klikke på linjen. */
export async function selectLine(page: Page, index = 0) {
  const p = await pointOnLine(page, index);
  await page.mouse.click(p.x, p.y);
}

/** Højreklikker på linjen og returnerer menuen. */
export async function lineMenu(page: Page) {
  const p = await pointOnLine(page);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  return menu;
}
