// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { welcome } from './helpers';

test('redigeringsformularen ligger inden for lærredet og over hjælpelinjen', async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.goto('/');
  await welcome(page)
    .getByRole('region', { name: 'Examples' })
    .getByRole('button', { name: 'Webshop database' })
    .click();

  const nodes = page.locator('[data-testid="diagram-node"]');
  await expect(nodes.first()).toBeVisible();
  let lowest = 0;
  let bottom = -1;
  for (let i = 0; i < (await nodes.count()); i++) {
    const box = await nodes.nth(i).boundingBox();
    if (box && box.y + box.height > bottom) {
      bottom = box.y + box.height;
      lowest = i;
    }
  }
  await nodes.nth(lowest).dblclick();

  const form = page.locator('.uml-field-form');
  const hints = page.locator('.dmx-hints');
  const canvas = page.locator('.react-flow');
  // Vent på at formularen er løftet færdig: bunden må ikke ligge under hjælpelinjen eller lærredet.
  await expect
    .poll(async () => {
      const f = await form.boundingBox();
      const h = await hints.boundingBox();
      const c = await canvas.boundingBox();
      if (!f || !h || !c) return false;
      return f.y + f.height <= h.y && f.y + f.height <= c.y + c.height;
    })
    .toBe(true);
});
