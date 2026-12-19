// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { expectViewportSettled, newDocument, node, openApp, stableBox } from './helpers';

/**
 * Synlige flader i lærredet under et træk: alt med farve eller skygge og en betydelig størrelse, der hverken
 * er et element, værktøj eller en fremhævet beholder. Det må ikke findes noget, mens en linje trækkes ud mod
 * tom plads (før museknappen slippes).
 */
async function strayAreas(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const canvas = document.querySelector('.react-flow');
    if (!canvas) return ['intet lærred'];
    const skip =
      '.react-flow__background, .react-flow__node, .react-flow__minimap, .react-flow__controls, .dmx-zoom, .dmx-hint';
    const found: string[] = [];
    for (const el of canvas.querySelectorAll<HTMLElement | SVGElement>('*')) {
      if (el.closest(skip) || el.closest('[data-drop-target]')) continue;
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 6000) continue;
      const bg = style.backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
      const painted = (bg[3] ?? 1) > 0.02 && !(bg.length === 3 && false);
      const filled =
        el instanceof SVGGraphicsElement && style.fill !== 'none' && style.fillOpacity !== '0';
      const shadow = style.boxShadow !== 'none' && style.boxShadow !== '';
      if (painted || shadow || (filled && el.tagName !== 'svg' && el.tagName !== 'g'))
        found.push(
          `${el.tagName}.${String(el.getAttribute('class'))} ${Math.round(r.width)}x${Math.round(r.height)}`,
        );
    }
    return found;
  });
}

/** WebKit markerer ellers tekst og elementer fra prikken til musen: det grå (blå) trappeformede område. */
const selectionCollapsed = (page: Page) =>
  page.evaluate(() => {
    const selection = window.getSelection();
    return !selection || selection.isCollapsed;
  });

async function dragFromBottomDot(page: Page, text: string, dy: number) {
  const target = node(page, text);
  await target.hover();
  const dot = await stableBox(target.locator('.dmx-connector-bottom'));
  await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2);
  await page.mouse.down();
  await page.mouse.move(dot.x + 20, dot.y + 60, { steps: 6 });
  await page.mouse.move(dot.x + 40, dot.y + dy, { steps: 12 });
}

test('aktivitetsdiagram: en strøm trukket ud af banen efterlader ingen grå flade uden for banen', async ({
  page,
}) => {
  await openApp(page);
  await newDocument(page, 'UML activity diagram');
  await page.getByRole('button', { name: 'New lane' }).click();
  await page.keyboard.press('Enter');
  await expectViewportSettled(page);
  const lane = await stableBox(page.locator('[data-node-type="uml.lane"]'));
  const action = await stableBox(node(page, 'Action'));
  await page.mouse.move(action.x + action.width / 2, action.y + action.height / 2);
  await page.mouse.down();
  await page.mouse.move(lane.x + lane.width / 2, lane.y + lane.height / 2, { steps: 12 });
  await page.mouse.up();
  await expectViewportSettled(page);

  await dragFromBottomDot(page, 'Action', 220);
  expect(await strayAreas(page)).toEqual([]);
  expect(await selectionCollapsed(page), 'intet markeret under trækket').toBe(true);
  await page.mouse.up();
  await page.keyboard.press('Escape');
});

test('DFD niveau 1: en strøm trukket ud mod tom plads efterlader ingen grå flade uden for rammen', async ({
  page,
}) => {
  await openApp(page);
  await newDocument(page, 'Data flow diagram');
  await expectViewportSettled(page);
  await node(page, 'System').click();
  await page.keyboard.press('Control+ArrowDown');
  await page.keyboard.press('Insert');
  await page.locator('.dfd-input').fill('Take order');
  await page.keyboard.press('Enter');
  await expectViewportSettled(page);

  await dragFromBottomDot(page, 'Take order', 160);
  expect(await strayAreas(page)).toEqual([]);
  expect(await selectionCollapsed(page), 'intet markeret under trækket').toBe(true);
  await page.mouse.up();
  await page.keyboard.press('Escape');
});
