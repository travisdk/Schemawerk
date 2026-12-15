// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { expectViewportSettled, importOutline, openApp } from './helpers';

const STATES = Array.from({ length: 5 }, (_, i) => `S${i + 1}`);
const PLANTUML = [
  '@startuml',
  '[*] --> S1',
  ...STATES.slice(1).map((s, i) => `S${i + 1} --> ${s}`),
  '@enduml',
].join('\n');

/** Det nederste der ligger oven på lærredet: tastaturtip, zoomknapper og minikort. */
async function overlayTop(page: Page) {
  const tops = await page
    .locator('.dmx-hints, .dmx-view-controls, .dmx-minimap')
    .evaluateAll((els) =>
      els
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0)
        .map((r) => r.top),
    );
  return Math.min(...tops);
}

async function expectAllNodesClear(page: Page) {
  await expectViewportSettled(page);
  const limit = await overlayTop(page);
  const canvas = await page.locator('.dmx-canvas').boundingBox();
  if (!canvas) throw new Error('mangler lærredet');
  const boxes = await page.locator('[data-testid="diagram-node"]').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { text: el.getAttribute('data-node-text'), top: r.top, bottom: r.bottom };
    }),
  );
  expect(boxes.length).toBeGreaterThanOrEqual(STATES.length);
  const zoom = await page
    .locator('.react-flow__viewport')
    .evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
  // Ved mindste zoom kan diagrammet ikke rummes i det synlige: så er det nederste det der tæller.
  const fits = zoom > 0.2 + 1e-6;
  for (const box of boxes) {
    expect(box.bottom, `«${box.text}» skal ligge over tastaturtippet`).toBeLessThanOrEqual(limit);
    if (fits)
      expect(box.top, `«${box.text}» skal ligge inden for lærredet`).toBeGreaterThanOrEqual(
        canvas.y,
      );
  }
}

/** Flere vinduehøjder: tippets højde er den samme, men hvilken zoomtrappe der rammes, er ikke. */
for (const height of [560, 640, 720]) {
  test(`efter import ligger det nederste element ikke under tastaturtippet (${height} px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 760, height });
    await openApp(page, 'UML state diagram');
    await importOutline(page, PLANTUML, 'PlantUML (state)');
    await expectAllNodesClear(page);
  });

  test(`«Fit» tager højde for tastaturtippet (${height} px)`, async ({ page }) => {
    await page.setViewportSize({ width: 760, height });
    await openApp(page, 'UML state diagram');
    await importOutline(page, PLANTUML, 'PlantUML (state)');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.getByRole('button', { name: 'Fit', exact: true }).click();
    await expectAllNodesClear(page);
  });
}
