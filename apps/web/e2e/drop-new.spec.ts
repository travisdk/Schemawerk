// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { docState, expectViewportSettled, newDocument, openApp } from './helpers';

const nodes = (page: Page) => page.locator('[data-testid="diagram-node"]');
const menu = (page: Page) => page.getByRole('menu', { name: 'New and connect' });

async function start(page: Page, type: string, button: string) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openApp(page);
  await newDocument(page, type);
  await page.getByRole('button', { name: button }).click();
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('.dmx-field, textarea')).toHaveCount(0);
  await expectViewportSettled(page);
}

/** Noden linjen trækkes fra: ER-entiteten med primærnøgle, aktøren i use case, ellers den nyeste. */
function sourceOf(page: Page, type: string) {
  if (type === 'ER diagram') return nodes(page).first();
  if (type === 'UML use case diagram') return page.locator('[data-node-type="uml.actor"]').last();
  return nodes(page).last();
}

/** Trækker fra den sidste nodes højre prik ud på tom plads; giver slippunktet. */
async function dragToEmpty(page: Page, source = nodes(page).last()) {
  await source.hover();
  const handle = await source.locator('.dmx-connector-right').boundingBox();
  if (!handle) throw new Error('mangler prikken');
  const from = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
  const spot = { x: from.x + 260, y: from.y + 150 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 20, { steps: 4 });
  await page.mouse.move(spot.x, spot.y, { steps: 12 });
  await page.mouse.up();
  return spot;
}

/** Et skærmpunkt i diagramkoordinater med det nuværende udsnit (lærredet kan panorere bagefter). */
const flowPoint = (page: Page, at: { x: number; y: number }) =>
  page.locator('.react-flow__viewport').evaluate((el, p) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    const pane = el.closest('.react-flow')?.getBoundingClientRect();
    if (!pane) throw new Error('mangler lærred');
    return { x: (p.x - pane.x - m.e) / m.a, y: (p.y - pane.y - m.f) / m.d };
  }, at);

interface Case {
  readonly type: string;
  readonly button: string;
  readonly choices: readonly string[];
  readonly pick: string;
}

const CASES: readonly Case[] = [
  {
    type: 'UML state diagram',
    button: 'New state',
    choices: ['New state', 'Choice', 'Final'],
    pick: 'New state',
  },
  { type: 'ER diagram', button: 'New entity', choices: ['New entity'], pick: 'New entity' },
  {
    type: 'UML class diagram',
    button: 'New class',
    choices: ['New class', 'New interface', 'New enum'],
    pick: 'New interface',
  },
  {
    type: 'UML activity diagram',
    button: 'New action',
    choices: ['New action', 'Decision', 'Fork/join', 'Final'],
    pick: 'New action',
  },
  {
    type: 'UML use case diagram',
    button: 'New actor',
    choices: ['New use case', 'New actor'],
    pick: 'New use case',
  },
];

for (const { type, button, choices, pick } of CASES) {
  test(`${type}: slip på tom plads giver en menu; valget opretter og forbinder i ét trin`, async ({
    page,
  }) => {
    await start(page, type, button);
    const before = await docState(page);
    const spot = await dragToEmpty(page, sourceOf(page, type));
    await expect(menu(page).getByRole('menuitem')).toHaveText([...choices]);
    const expected = await flowPoint(page, spot);

    await menu(page).getByRole('menuitem', { name: pick }).click();
    await expect(nodes(page)).toHaveCount(before.nodes.length + 1);
    const after = await docState(page);
    expect(after.edges).toHaveLength(before.edges.length + 1);
    const created = after.nodes.find((n) => !before.nodes.some((m) => m.id === n.id));
    expect(after.edges.at(-1)?.target).toBe(created?.id);
    const box = await page.evaluate(
      (id) => window.schemawerk?.store.getState().layout.nodes.get(id),
      created?.id ?? '',
    );
    if (!box) throw new Error('mangler den nye node');
    // Midten ligger ved slippunktet (på nær gitteret; formularen kan gøre boksen bredere bagefter).
    expect(Math.abs(box.x + box.width / 2 - expected.x)).toBeLessThan(24);
    expect(Math.abs(box.y + box.height / 2 - expected.y)).toBeLessThan(24);

    // Afslut navngivningen og fortryd én gang: både noden og linjen er væk.
    await page.keyboard.press('Control+Enter');
    await expect(page.locator('.dmx-field, textarea')).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await docState(page)).nodes.length).toBe(before.nodes.length);
    expect((await docState(page)).edges).toHaveLength(before.edges.length);
  });

  test(`${type}: Escape og klik udenfor annullerer uden ændringer`, async ({ page }) => {
    await start(page, type, button);
    const before = await docState(page);
    await dragToEmpty(page, sourceOf(page, type));
    await expect(menu(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
    await dragToEmpty(page, sourceOf(page, type));
    await expect(menu(page)).toBeVisible();
    await page.mouse.click(60, 450);
    await expect(menu(page)).toHaveCount(0);
    expect(await docState(page)).toEqual(before);
  });
}

test('ER: den nye entitet får fremmednøglen, koblet til den, linjen kom fra', async ({ page }) => {
  await start(page, 'ER diagram', 'New entity');
  await dragToEmpty(page, nodes(page).first());
  await menu(page).getByRole('menuitem', { name: 'New entity' }).click();
  const { nodes: all, edges } = await docState(page);
  const many = all.find((n) => n.id === edges.at(-1)?.target);
  const attributes = many?.data.attributes as { name: string; fk?: unknown }[];
  expect(attributes.map((a) => a.name)).toContain('entity_id');
  await expect(page.locator(`[data-id="${many?.id}"]`)).toContainText('entity_id');
});
