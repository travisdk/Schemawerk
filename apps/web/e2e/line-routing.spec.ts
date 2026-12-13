// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { docState, importOutline, node, openApp } from './helpers';

/** Antal punkter i en relations sti, og om alle stykker er vandrette/lodrette. */
async function lineShape(page: Page, edgeId: string) {
  const d =
    (await page.locator(`[data-relation-id="${edgeId}"] .uml-line`).getAttribute('d')) ?? '';
  const points = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const axisAligned = points
    .slice(1)
    .every(([x, y], i) => x === points[i]?.[0] || y === points[i]?.[1]);
  return { count: points.length, axisAligned };
}

test('linjer med rette vinkler for hele diagrammet og for én relation', async ({ page }) => {
  await openApp(page, 'UML class diagram');
  await importOutline(
    page,
    '@startuml\nclass Kunde\nclass Ordre\nclass Vare\nKunde --> Ordre\nKunde --> Vare\n@enduml',
    'PlantUML (class)',
  );
  await expect(node(page, 'Vare')).toBeVisible();
  // Læg Vare skråt for Kunde (ned og til siden, uanset arrangeringen), så linjen skal knække.
  const doc = await docState(page);
  const [toOrdre, toVare] = doc.edges.map((e) => e.id);
  if (!toOrdre || !toVare) throw new Error('mangler relationer');
  await node(page, 'Vare').click();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowDown');
  for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowRight');
  expect((await lineShape(page, toVare)).count).toBe(2);

  await page.getByRole('button', { name: /^Lines: Straight/ }).click();
  await page.getByRole('menuitemradio', { name: 'Right angles' }).click();
  await expect(page.getByRole('button', { name: /^Lines: Right angles/ })).toBeVisible();
  expect((await docState(page)).styles['@document']).toEqual({ routing: 'orthogonal' });
  const bent = await lineShape(page, toVare);
  expect(bent.count).toBeGreaterThan(2);
  expect(bent.axisAligned).toBe(true);

  // Relationens egen menu (markér den og åbn menuen med tastaturet): kun den bliver lige igen.
  await page.evaluate((id) => window.schemawerk?.store.getState().select(id), toVare);
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu', { name: 'Element' });
  await expect(menu.getByRole('menuitemradio', { name: 'Right angles' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await menu.getByRole('menuitemradio', { name: 'Straight' }).click();
  expect((await lineShape(page, toVare)).count).toBe(2);
  expect((await docState(page)).styles[toVare]).toEqual({ routing: 'straight' });

  // Fortryd: relationen følger igen diagrammets rette vinkler.
  await page.keyboard.press('Control+z');
  expect((await lineShape(page, toVare)).count).toBeGreaterThan(2);
  await page.keyboard.press('Control+z');
  expect((await lineShape(page, toVare)).count).toBe(2);
  expect((await docState(page)).styles['@document']).toBeUndefined();
});
