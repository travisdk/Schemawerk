// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { stableBox, welcome } from './helpers';

test('den lille værktøjslinje over en besked dækker ingen tekst', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/');
  await welcome(page)
    .getByRole('region', { name: 'Examples' })
    .getByRole('button', { name: 'Login with token' })
    .click();
  const hits = page.locator('.react-flow__edge .uml-hit');
  await expect(hits.first()).toBeAttached();
  const count = await hits.count();
  expect(count).toBeGreaterThan(5);

  for (let i = 0; i < count; i++) {
    const hit = await stableBox(hits.nth(i));
    await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2);
    const tools = page.locator('.uml-edge-tools');
    // Den forrige beskeds værktøjslinje forsvinder, når musen forlader den; vent på den tilstand.
    await expect(tools).toHaveCount(1);
    const bars = await tools.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }),
    );
    const texts = await page.locator('.react-flow text').evaluateAll((els) =>
      els
        .map((el) => ({ text: el.textContent ?? '', r: el.getBoundingClientRect() }))
        .filter((t) => t.text.trim() !== '' && t.r.width > 0)
        .map((t) => ({ text: t.text, x: t.r.x, y: t.r.y, width: t.r.width, height: t.r.height })),
    );
    for (const bar of bars) {
      for (const t of texts) {
        const overlaps =
          bar.x < t.x + t.width &&
          t.x < bar.x + bar.width &&
          bar.y < t.y + t.height &&
          t.y < bar.y + bar.height;
        expect(overlaps, `besked ${i}: værktøjslinjen dækker «${t.text}»`).toBe(false);
      }
    }
  }
});
