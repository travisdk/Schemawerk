// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { docState, expectViewportSettled, newDocument, openApp } from './helpers';

const lanes = (page: Page) => page.locator('[data-node-type="uml.lane"]');

async function newLane(page: Page, name: string) {
  await page.getByRole('button', { name: 'New lane' }).click();
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await expectViewportSettled(page);
}

/** Banernes overskrifter og kanter, fra venstre mod højre. */
async function laneRow(page: Page) {
  const all = await lanes(page).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: el.getAttribute('data-node-text') ?? '',
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
      };
    }),
  );
  return all.sort((a, b) => a.x - b.x);
}

async function expectOneTable(page: Page, names: string[]) {
  const row = await laneRow(page);
  expect(row.map((l) => l.text)).toEqual(names);
  for (let i = 1; i < row.length; i++) {
    const [left, right] = [row[i - 1], row[i]];
    if (!left || !right) continue;
    // Banerne støder op til hinanden: ingen mellemrum og ingen overlap, med samme top og højde.
    expect(Math.abs(left.x + left.width - right.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(left.height - right.height)).toBeLessThanOrEqual(1);
  }
}

test.describe('svømmebaner', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page);
    await newDocument(page, 'UML activity diagram');
    await expectViewportSettled(page);
  });

  test('nye baner lægges ved siden af de eksisterende i én sammenhængende tabel', async ({
    page,
  }) => {
    await newLane(page, 'Kunde');
    await newLane(page, 'Lager');
    await newLane(page, 'Økonomi');
    await expectOneTable(page, ['Kunde', 'Lager', 'Økonomi']);
  });

  test('baner omarrangeres ved at trække i overskriften', async ({ page }) => {
    await newLane(page, 'Kunde');
    await newLane(page, 'Lager');
    await newLane(page, 'Økonomi');
    const third = lanes(page).filter({ hasText: 'Økonomi' }).locator('.act-lane-title');
    const first = await lanes(page).filter({ hasText: 'Kunde' }).boundingBox();
    const grab = await third.boundingBox();
    if (!first || !grab) throw new Error('mangler baner');
    const from = { x: grab.x + grab.width / 2, y: grab.y + grab.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 40, from.y, { steps: 4 });
    await page.mouse.move(first.x + 20, from.y, { steps: 14 });
    await page.mouse.up();
    await expectViewportSettled(page);
    await expectOneTable(page, ['Økonomi', 'Kunde', 'Lager']);
    expect((await docState(page)).nodes.filter((n) => n.type === 'uml.lane')).toHaveLength(3);
  });

  test('værktøjslinjen forklarer, hvad en bane er', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'New lane' })).toHaveAttribute(
      'title',
      /who performs the actions/,
    );
  });
});
