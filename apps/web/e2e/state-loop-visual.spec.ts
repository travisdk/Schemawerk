// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { docState, expectViewportSettled, importOutline, node, openApp } from './helpers';

const PLANTUML = [
  '@startuml',
  '[*] --> Ny',
  'Ny --> Ny : ny info fra kunde',
  'Ny --> Behandles : godkendt',
  'Behandles --> [*]',
  '@enduml',
].join('\n');

async function chooseLines(page: Page, name: 'Straight' | 'Right angles') {
  await page.getByRole('button', { name: /^Lines: / }).click();
  await page.getByRole('menuitemradio', { name }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^Lines: ${name}`) })).toBeVisible();
}

/** Start- og slutpunktet af løkken i skærmkoordinater. */
async function loopEnds(page: Page, id: string) {
  return page.locator(`[data-relation-id="${id}"] .uml-line`).evaluate((el: SVGPathElement) => {
    const m = el.getScreenCTM();
    if (!m) throw new Error('mangler matrix');
    const at = (length: number) => {
      const p = el.getPointAtLength(length);
      return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
    };
    return { start: at(0), end: at(el.getTotalLength()) };
  });
}

const sideOf = (
  p: { x: number; y: number },
  box: { x: number; y: number; width: number; height: number },
) => {
  const d = {
    left: Math.abs(p.x - box.x),
    right: Math.abs(p.x - (box.x + box.width)),
    top: Math.abs(p.y - box.y),
    bottom: Math.abs(p.y - (box.y + box.height)),
  };
  return Object.entries(d).sort((a, b) => a[1] - b[1])[0]?.[0];
};

for (const [name, lines] of [
  ['automatic', null],
  ['straight', 'Straight'],
  ['right-angles', 'Right angles'],
] as const) {
  test(`en tilstands løkke går ud og ind på samme side (${name})`, async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 700 });
    await openApp(page, 'UML state diagram');
    await importOutline(page, PLANTUML, 'PlantUML (state)');
    await expectViewportSettled(page);
    if (lines) await chooseLines(page, lines);
    await expectViewportSettled(page);

    const loop = (await docState(page)).edges.find((e) => e.source === e.target);
    if (!loop) throw new Error('mangler løkken');
    const box = await node(page, 'Ny').boundingBox();
    if (!box) throw new Error('mangler tilstanden');
    const { start, end } = await loopEnds(page, loop.id);
    expect(sideOf(start, box)).toBe(sideOf(end, box));
    expect(Math.hypot(start.x - end.x, start.y - end.y)).toBeGreaterThan(12);

    const label = await page.getByText('ny info fra kunde').boundingBox();
    if (!label) throw new Error('teksten er ikke synlig');
    const overlaps =
      label.x < box.x + box.width &&
      box.x < label.x + label.width &&
      label.y < box.y + box.height &&
      box.y < label.y + label.height;
    expect(overlaps).toBe(false);

    // Uden markering og håndtag. Teksten skjules i billedet: skriftgengivelsen er forskellig fra maskine
    // til maskine (Linux Mint, Ubuntu i CI), og den må ikke ændre referencen. Positionerne er allerede
    // tjekket ovenfor. Udsnittet har fast størrelse omkring tilstanden, så det ikke følger teksternes bredde.
    await page.mouse.click(40, 380);
    await expect(page.locator('.react-flow__node.selected')).toHaveCount(0);
    await page.addStyleTag({
      content:
        '[data-testid="diagram-node"], svg text { color: transparent !important; fill: transparent !important; }',
    });
    const clip = { x: box.x - 140, y: box.y - 140, width: 440, height: 320 };
    // CI (Ubuntu 22.04) gengiver skrifterne og tekstmålene lidt anderledes end Linux Mint, så CI har egne
    // referencer (`-ci`). De er lavet i samme Ubuntu-billede som CI, med CI's skrifter.
    const snapshot = `state-loop-${name}${process.env.CI ? '-ci' : ''}.png`;
    await expect(page).toHaveScreenshot(snapshot, { clip });
  });
}
