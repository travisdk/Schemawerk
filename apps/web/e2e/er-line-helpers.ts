// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, type Page } from '@playwright/test';

/** Lærredets zoom, læst fra React Flows transformation. */
export const zoomOf = (page: Page) =>
  page
    .locator('.react-flow__viewport')
    .evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);

/** Den første relationslinjes ender på skærmen (kilde og mål). */
export async function firstLineEnds(page: Page) {
  const id = await page.locator('[data-relation-id]').first().getAttribute('data-relation-id');
  return page.locator(`[data-relation-id="${id}"] .uml-line`).evaluate((el: SVGPathElement) => {
    const m = el.getScreenCTM();
    if (!m) throw new Error('mangler matrix');
    const at = (length: number) => {
      const p = el.getPointAtLength(length);
      return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
    };
    return { source: at(0), target: at(el.getTotalLength()) };
  });
}

/** Vælger linjetypen i «Lines»-menuen, som brugeren gør. */
export async function chooseLines(page: Page, name: 'Straight' | 'Right angles') {
  await page.getByRole('button', { name: /^Lines: / }).click();
  await page.getByRole('menuitemradio', { name }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^Lines: ${name}`) })).toBeVisible();
}
