// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { test, type Page } from '@playwright/test';
import { median, writeResults, type Measurement } from '../../../bench/src/measure';
import { classDiagram, type SyntheticDocument } from '../../../bench/src/synthetic';

/**
 * Tid fra en ændring til færdig rendering i webappen (produktionsbuild,
 * Chromium): 400 klasser efter «Arrangér»; en klasse flyttes via storen, og tiden måles til næste billede
 * efter at nodens position er opdateret i DOM'en.
 */
const results: Measurement[] = [];
const RUNS = 5;

async function load(page: Page, doc: SyntheticDocument) {
  await page.goto('/');
  await page.getByRole('button', { name: 'UML class diagram', exact: true }).click();
  await page.locator('[data-testid="diagram-node"]').first().waitFor();
  await page.evaluate((json) => {
    const api = window.schemawerk;
    if (!api) throw new Error('Editor-API mangler');
    api.store.getState().loadDocument(JSON.parse(json));
  }, JSON.stringify(doc));
  await page.locator('[data-node-id="c0"]').waitFor({ timeout: 600_000 });
  // Som et importeret diagram: «Arrangér» lægger klasserne i lag efter relationerne.
  await page.evaluate(() => {
    const state = window.schemawerk?.store.getState();
    const arrange = state?.type.actions?.find((a) => a.id === 'arrange');
    if (!state || !arrange) throw new Error('Kan ikke arrangere');
    state.dispatch(arrange.run(state.context()));
  });
}

/**
 * En klasse der er tegnet nær midten af lærredet, når tegningen har sat sig
 * (lærredet tegner kun noder i og nær det synlige udsnit).
 */
function visibleClass(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    for (let i = 0; i < 20; i++) await frame();
    const canvas = document.querySelector('[data-testid="canvas"]')?.getBoundingClientRect();
    if (!canvas) throw new Error('Intet lærred');
    const cx = canvas.left + canvas.width / 2;
    const cy = canvas.top + canvas.height / 2;
    let best: { id: string; distance: number } | null = null;
    for (const node of document.querySelectorAll('.react-flow__node')) {
      const r = node.getBoundingClientRect();
      const id = node.getAttribute('data-id');
      const distance = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
      if (id && (!best || distance < best.distance)) best = { id, distance };
    }
    if (!best) throw new Error('Ingen synlige noder');
    return best.id;
  });
}

/** Flytter klassen 20 punkter og måler til første billede med den nye position. */
function moveAndPaint(page: Page, id: string, step: number): Promise<number> {
  return page.evaluate(
    ({ id, step }) =>
      new Promise<number>((resolve, reject) => {
        const api = window.schemawerk;
        const element = document.querySelector(`.react-flow__node[data-id="${id}"]`);
        if (!api || !(element instanceof HTMLElement)) return reject(new Error('Mangler node'));
        const before = element.style.transform;
        const state = api.store.getState();
        const item = state.layout.nodes.get(id);
        if (!item || !state.type.moveNode) return reject(new Error('Kan ikke flytte'));
        const t0 = performance.now();
        const effect = state.type.moveNode(state.context(), id, { x: item.x + step, y: item.y });
        state.dispatch(effect);
        const check = () => {
          if (element.style.transform !== before) {
            // Næste billede efter at DOM'en er opdateret, er det der vises.
            requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - t0), 0));
          } else requestAnimationFrame(check);
        };
        check();
      }),
    { id, step },
  );
}

for (const orthogonal of [false, true]) {
  const name = `400 klasser, ${orthogonal ? 'rette vinkler' : 'lige linjer'}`;
  test(`ændring til rendering, ${name}`, async ({ page }) => {
    test.setTimeout(30 * 60_000);
    await load(page, classDiagram(400, orthogonal));
    const id = await visibleClass(page);
    const times: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      await page.locator(`.react-flow__node[data-id="${id}"]`).waitFor();
      times.push(await moveAndPaint(page, id, i % 2 ? -20 : 20));
    }
    results.push({
      group: 'Rendering i browseren (Chromium)',
      name: `Ændring til færdig rendering, ${name}`,
      median: median(times),
      runs: times.length,
    });
  });
}

test.afterAll(() => {
  writeResults(process.env.BENCH_BROWSER_OUT ?? '../../bench/.results/browser.json', results);
});
