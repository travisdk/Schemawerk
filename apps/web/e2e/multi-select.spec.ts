// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { docState, importOutline, node, openApp, stableBox } from './helpers';

const selected = (page: Page) => page.locator('[data-testid="diagram-node"][data-selected="true"]');

async function positions(page: Page) {
  const doc = await docState(page);
  return Object.fromEntries(
    doc.nodes.map((n) => [n.text, { x: n.data.x as number, y: n.data.y as number }]),
  );
}

test.beforeEach(async ({ page }) => {
  await openApp(page, 'UML-klassediagram');
  await importOutline(
    page,
    '@startuml\nclass Kunde\nclass Ordre\nclass Vare\nKunde --> Ordre\n@enduml',
    'PlantUML (klasse)',
  );
  await expect(node(page, 'Vare')).toBeVisible();
});

test('Shift+klik markerer flere, og de flyttes samlet som ét undo-trin', async ({ page }) => {
  await node(page, 'Kunde').click();
  await node(page, 'Ordre').click({ modifiers: ['Shift'] });
  await expect(selected(page)).toHaveCount(2);
  // Shift+klik igen fjerner fra markeringen.
  await node(page, 'Vare').click({ modifiers: ['Shift'] });
  await expect(selected(page)).toHaveCount(3);
  await node(page, 'Vare').click({ modifiers: ['Shift'] });
  await expect(selected(page)).toHaveCount(2);

  const before = await positions(page);
  const box = await stableBox(node(page, 'Kunde'));
  await page.mouse.move(box.x + box.width / 2, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + 60, { steps: 8 });
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + 112, { steps: 8 });
  await page.mouse.up();
  const after = await positions(page);
  const dx = (after.Kunde?.x ?? 0) - (before.Kunde?.x ?? 0);
  const dy = (after.Kunde?.y ?? 0) - (before.Kunde?.y ?? 0);
  expect(dx).toBeGreaterThan(40);
  expect(dy).toBeGreaterThan(40);
  expect(after.Ordre).toEqual({ x: (before.Ordre?.x ?? 0) + dx, y: (before.Ordre?.y ?? 0) + dy });
  expect(after.Vare).toEqual(before.Vare);
  await expect(selected(page)).toHaveCount(2);

  // Piletast flytter hele markeringen.
  await page.keyboard.press('ArrowRight');
  const nudged = await positions(page);
  expect((nudged.Kunde?.x ?? 0) - (after.Kunde?.x ?? 0)).toBeGreaterThan(0);
  expect((nudged.Ordre?.x ?? 0) - (after.Ordre?.x ?? 0)).toBe(
    (nudged.Kunde?.x ?? 0) - (after.Kunde?.x ?? 0),
  );

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await positions(page)).toEqual(before);

  // Klik uden Shift vælger kun det ene; Escape fjerner flervalget.
  await page.keyboard.press('Control+a');
  await expect(selected(page)).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(selected(page)).toHaveCount(0);
});

test('markeringsfirkant på den tomme flade, og Delete sletter alt markeret', async ({ page }) => {
  const canvas = await page.getByTestId('canvas').boundingBox();
  if (!canvas) throw new Error('mangler lærred');
  await page.mouse.move(canvas.x + 12, canvas.y + 12);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2, { steps: 5 });
  await expect(page.getByTestId('marquee')).toBeVisible();
  await page.mouse.move(canvas.x + canvas.width - 12, canvas.y + canvas.height - 60, {
    steps: 5,
  });
  await page.mouse.up();
  await expect(page.getByTestId('marquee')).toHaveCount(0);
  await expect(selected(page)).toHaveCount(3);

  await page.keyboard.press('Delete');
  let doc = await docState(page);
  expect(doc.nodes).toHaveLength(0);
  expect(doc.edges).toHaveLength(0);
  await page.keyboard.press('Control+z');
  doc = await docState(page);
  expect(doc.nodes).toHaveLength(3);
  expect(doc.edges).toHaveLength(1);

  // Klik på den tomme flade fjerner markeringen.
  await page.mouse.click(canvas.x + 12, canvas.y + 12);
  await expect(page.locator('[data-selected="true"]')).toHaveCount(0);
});

test('kopiér og indsæt (Ctrl+C/V/X): nye elementer markeres og lægges forskudt', async ({
  page,
}) => {
  await node(page, 'Kunde').click();
  await node(page, 'Ordre').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect.poll(async () => (await docState(page)).nodes.length).toBe(5);
  let doc = await docState(page);
  expect(doc.nodes.map((n) => n.text).sort()).toEqual(['Kunde', 'Kunde', 'Ordre', 'Ordre', 'Vare']);
  expect(doc.edges).toHaveLength(2);
  const copies = doc.nodes.slice(3);
  // Kopien af relationen forbinder kopierne.
  expect(doc.edges[1]).toMatchObject({ source: copies[0]?.id, target: copies[1]?.id });
  await expect(selected(page)).toHaveCount(2);
  await expect(page.locator(`[data-node-id="${copies[0]?.id}"][data-selected="true"]`)).toHaveCount(
    1,
  );
  const original = doc.nodes[0]?.data as { x: number; y: number };
  const first = copies[0]?.data as { x: number; y: number };
  expect(first.x).toBeGreaterThan(original.x);
  expect(first.y).toBeGreaterThan(original.y);

  // Endnu en indsættelse lægges længere væk.
  await page.keyboard.press('Control+v');
  await expect.poll(async () => (await docState(page)).nodes.length).toBe(7);
  doc = await docState(page);
  const second = doc.nodes[5]?.data as { x: number; y: number };
  expect(second.x).toBeGreaterThan(first.x);

  // Ét undo fjerner en hel indsættelse.
  await page.keyboard.press('Control+z');
  expect((await docState(page)).nodes).toHaveLength(5);

  // Klip: elementet forsvinder og kan indsættes igen.
  await node(page, 'Vare').click();
  await page.keyboard.press('Control+x');
  expect((await docState(page)).nodes.map((n) => n.text)).not.toContain('Vare');
  await page.keyboard.press('Control+v');
  await expect.poll(async () => (await docState(page)).nodes.map((n) => n.text)).toContain('Vare');
});
