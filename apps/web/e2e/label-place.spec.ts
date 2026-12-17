// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  expectViewportSettled,
  importOutline,
  node,
  openApp,
  useFallbackFileApi as fallbackFileApi,
} from './helpers';

const label = (page: Page) => page.locator('.uml-label', { hasText: 'bestiller' });

async function start(page: Page, lines: 'Straight' | 'Right angles') {
  await page.setViewportSize({ width: 1400, height: 900 });
  await fallbackFileApi(page);
  await openApp(page, 'UML class diagram');
  await importOutline(
    page,
    '@startuml\nclass Kunde\nclass Ordre\nKunde --> Ordre : bestiller\n@enduml',
    'PlantUML (class)',
  );
  await node(page, 'Ordre').click();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowDown');
  for (let i = 0; i < 14; i++) await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Lines: / }).click();
  await page.getByRole('menuitemradio', { name: lines }).click();
  await page.getByRole('button', { name: 'Fit' }).click();
  await expectViewportSettled(page);
}

/** Punktet en andel henne ad linjen, på skærmen. */
function onLine(page: Page, fraction: number) {
  return page.locator('.uml-line').evaluate((path: SVGPathElement, f) => {
    const p = path.getPointAtLength(path.getTotalLength() * f);
    const at = p.matrixTransform(path.getScreenCTM() ?? undefined);
    return { x: at.x, y: at.y };
  }, fraction);
}

/** Midten af det længste lige stykke, og om det er vandret. */
function longestSegment(page: Page) {
  return page.locator('.uml-line').evaluate((path: SVGPathElement) => {
    const points = [...(path.getAttribute('d') ?? '').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(
      (m) => new DOMPoint(Number(m[1]), Number(m[2])),
    );
    const segments = points.slice(1).map((b, i) => ({ a: points[i] as DOMPoint, b }));
    const length = (s: { a: DOMPoint; b: DOMPoint }) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const best = segments.reduce((x, y) => (length(y) > length(x) ? y : x));
    const middle = new DOMPoint((best.a.x + best.b.x) / 2, (best.a.y + best.b.y) / 2);
    const at = middle.matrixTransform(path.getScreenCTM() ?? undefined);
    return { x: at.x, y: at.y, level: Math.abs(best.a.y - best.b.y) < 0.5 };
  });
}

async function centre(page: Page) {
  const box = await label(page).boundingBox();
  if (!box) throw new Error('mangler tekst');
  return { ...box, x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('rette vinkler: midt på det længste stykke, over eller til højre', async ({ page }) => {
  await start(page, 'Right angles');
  const middle = await longestSegment(page);
  const text = await centre(page);
  if (middle.level) {
    expect(Math.abs(text.x - middle.x)).toBeLessThan(3);
    expect(text.y).toBeLessThan(middle.y);
    expect(middle.y - text.y).toBeLessThan(30);
  } else {
    expect(Math.abs(text.y - middle.y)).toBeLessThan(3);
    expect(text.x - text.width / 2).toBeGreaterThan(middle.x);
  }
});

test('teksten kan trækkes langs linjen, gemmes og nulstilles', async ({ page }) => {
  await start(page, 'Straight');
  const middle = await onLine(page, 0.5);
  const home = await centre(page);
  expect(Math.abs(home.x - middle.x)).toBeLessThan(home.width);
  expect(home.y).toBeLessThan(middle.y);

  const goal = await onLine(page, 0.8);
  await page.mouse.move(home.x, home.y);
  await page.mouse.down();
  await page.mouse.move(goal.x, goal.y, { steps: 8 });
  await page.mouse.up();
  const moved = await centre(page);
  const beside = await onLine(page, 0.8);
  expect(Math.hypot(moved.x - beside.x, moved.y - beside.y)).toBeLessThan(home.width);
  expect(moved.x).toBeGreaterThan(home.x + 40);
  // Et træk åbner ikke redigeringen.
  await expect(page.getByLabel('Relation name')).toHaveCount(0);

  // Placeringen er en andel af længden: den følger med, når elementet flyttes.
  await node(page, 'Ordre').click();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Escape');
  await expectViewportSettled(page);
  const after = await centre(page);
  const further = await onLine(page, 0.8);
  expect(Math.hypot(after.x - further.x, after.y - further.y)).toBeLessThan(home.width);

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  const svg = await readFile((await (await pending).path()) ?? '', 'utf8');
  const at = /<text x="([-\d.]+)"[^>]*>bestiller</.exec(svg);
  const shown = await label(page).getAttribute('x');
  expect(Number(at?.[1])).toBeCloseTo(Number(shown), 0);

  const hit = await onLine(page, 0.3);
  await page.mouse.click(hit.x, hit.y, { button: 'right' });
  await page.getByRole('menuitem', { name: 'Automatic placement' }).click();
  const reset = await centre(page);
  const half = await onLine(page, 0.5);
  expect(Math.abs(reset.x - half.x)).toBeLessThan(home.width);
  await page.keyboard.press('Control+z');
  expect((await centre(page)).x).toBeCloseTo(after.x, 0);
});
