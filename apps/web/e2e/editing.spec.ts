// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import {
  expectViewportSettled,
  SAMPLE,
  expectOutline,
  expectSelected,
  importOutline,
  node,
  openApp,
  typeAndCommit,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('nyt dokument starter med én central rodnode', async ({ page }) => {
  await expect(page.locator('[data-testid="diagram-node"]')).toHaveCount(1);
  await expectSelected(page, 'Central idea');
  await expectOutline(page, '# Central idea\n');
});

test('opretter emner med Tab og Enter', async ({ page }) => {
  await page.keyboard.press('Tab');
  await typeAndCommit(page, 'Første');
  await page.keyboard.press('Enter');
  await typeAndCommit(page, 'Anden');
  await page.keyboard.press('Tab');
  await typeAndCommit(page, 'Under anden');
  await page.keyboard.press('Enter');
  await typeAndCommit(page, 'Også under anden');
  await expectOutline(
    page,
    '# Central idea\n- Første\n- Anden\n  - Under anden\n  - Også under anden\n',
  );

  // Enter på roden opretter et barn.
  await page.keyboard.press('Home');
  await expectSelected(page, 'Central idea');
  await page.keyboard.press('Enter');
  await typeAndCommit(page, 'Tredje');
  await expectOutline(
    page,
    '# Central idea\n- Første\n- Anden\n  - Under anden\n  - Også under anden\n- Tredje\n',
  );

  // Tab under redigering gemmer teksten og opretter et barn.
  await page.keyboard.press('Tab');
  await page.keyboard.type('X');
  await page.keyboard.press('Tab');
  await typeAndCommit(page, 'Y');
  await expectOutline(
    page,
    '# Central idea\n- Første\n- Anden\n  - Under anden\n  - Også under anden\n- Tredje\n  - X\n    - Y\n',
  );
  await expect(node(page, 'Y')).toBeVisible();
});

test('Escape på et nyt emne fjerner det igen', async ({ page }) => {
  await page.keyboard.press('Tab');
  await page.keyboard.type('Fortrudt');
  await page.keyboard.press('Escape');
  await expectOutline(page, '# Central idea\n');
  await expectSelected(page, 'Central idea');
});

test('navigerer med piletasterne ud fra layoutet', async ({ page }) => {
  await importOutline(page, SAMPLE);
  // A og C ligger til højre, B og D til venstre.
  await expectSelected(page, 'Projekt');
  await page.keyboard.press('ArrowRight');
  await expectSelected(page, 'A');
  await page.keyboard.press('ArrowRight');
  await expectSelected(page, 'A1');
  await page.keyboard.press('ArrowDown');
  await expectSelected(page, 'A2');
  await page.keyboard.press('ArrowUp');
  await expectSelected(page, 'A1');
  await page.keyboard.press('ArrowLeft');
  await expectSelected(page, 'A');
  await page.keyboard.press('ArrowDown');
  await expectSelected(page, 'C');
  await page.keyboard.press('ArrowLeft');
  await expectSelected(page, 'Projekt');
  await page.keyboard.press('ArrowLeft');
  await expectSelected(page, 'B');
  await page.keyboard.press('ArrowLeft');
  await expectSelected(page, 'B1');
  await page.keyboard.press('ArrowRight');
  await expectSelected(page, 'B');
  await page.keyboard.press('ArrowDown');
  await expectSelected(page, 'D');
});

test('redigerer tekst med F2, ved at skrive og med dobbeltklik', async ({ page }) => {
  await importOutline(page, SAMPLE);
  await page.keyboard.press('ArrowRight');
  await expectSelected(page, 'A');

  await page.keyboard.press('F2');
  await typeAndCommit(page, 'Alfa');
  await expect(node(page, 'Alfa')).toBeVisible();

  // Begynd at skrive: erstatter teksten.
  await page.keyboard.type('Beta');
  await page.keyboard.press('Enter');
  await expect(node(page, 'Beta')).toBeVisible();

  // Escape afbryder uden ændring.
  await page.keyboard.press('F2');
  await page.keyboard.type('Ignoreres');
  await page.keyboard.press('Escape');
  await expect(node(page, 'Beta')).toBeVisible();

  await node(page, 'B1').dblclick();
  await typeAndCommit(page, 'Bravo 1');
  await expectOutline(page, '# Projekt\n- Beta\n  - A1\n  - A2\n- B\n  - Bravo 1\n- C\n- D\n');
});

test('sletter et emne med hele dets undertræ, men ikke roden', async ({ page }) => {
  await importOutline(page, SAMPLE);
  await node(page, 'A').click();
  await page.keyboard.press('Delete');
  await expectOutline(page, '# Projekt\n- B\n  - B1\n- C\n- D\n');
  await expect(node(page, 'A1')).toHaveCount(0);

  await node(page, 'B').click();
  await page.keyboard.press('Backspace');
  await expectOutline(page, '# Projekt\n- C\n- D\n');

  await page.keyboard.press('Home');
  await page.keyboard.press('Delete');
  await expectOutline(page, '# Projekt\n- C\n- D\n');
});

test('folder en gren ind og ud med indikator for skjulte emner', async ({ page }) => {
  await importOutline(page, SAMPLE);
  await node(page, 'A').click();
  await page.keyboard.press(' ');
  await expect(node(page, 'A1')).toHaveCount(0);
  await expect(node(page, 'A').getByLabel('2 hidden topics')).toBeVisible();
  await page.keyboard.press(' ');
  await expect(node(page, 'A1')).toBeVisible();
  await expect(node(page, 'A').getByLabel('2 hidden topics')).toHaveCount(0);
});

test('fortryd og gentag dækker tekst, oprettelse, sletning og fold', async ({ page }) => {
  await importOutline(page, SAMPLE);
  const initial = SAMPLE;
  await node(page, 'C').click();
  await page.keyboard.press('Tab');
  await typeAndCommit(page, 'C1'); // ét trin: oprettelse + tekst
  await page.keyboard.press('F2');
  await typeAndCommit(page, 'C-et'); // tekstændring
  await node(page, 'A').click();
  await page.keyboard.press(' '); // fold
  await node(page, 'B').click();
  await page.keyboard.press('Delete'); // slet

  const final = '# Projekt\n- A\n  - A1\n  - A2\n- C\n  - C-et\n- D\n';
  await expectOutline(page, final);
  await expect(node(page, 'A1')).toHaveCount(0);

  await page.keyboard.press('Control+z');
  await expectOutline(page, initial.replace('- C\n', '- C\n  - C-et\n'));
  await page.keyboard.press('Control+z');
  await expect(node(page, 'A1')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expectOutline(page, initial.replace('- C\n', '- C\n  - C1\n'));
  await page.keyboard.press('Control+z');
  await expectOutline(page, initial);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();

  await page.keyboard.press('Control+y');
  await expectOutline(page, initial.replace('- C\n', '- C\n  - C1\n'));
  await page.keyboard.press('Control+Shift+Z');
  await page.keyboard.press('Control+Shift+Z');
  await expect(node(page, 'A1')).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expectOutline(page, final);
  await expect(page.getByRole('button', { name: 'Redo' })).toBeDisabled();
});

test('trækker et emne over på et andet for at flytte det', async ({ page }) => {
  await importOutline(page, SAMPLE);
  const source = node(page, 'A2');
  const target = node(page, 'B');
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('mangler positioner');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 10, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await expect(target).toHaveAttribute('data-drop-target', 'true');
  await page.mouse.up();
  await expectOutline(page, '# Projekt\n- A\n  - A1\n- B\n  - B1\n  - A2\n- C\n- D\n');
  await page.keyboard.press('Control+z');
  await expectOutline(page, SAMPLE);
});

test('ændrer farven på en gren', async ({ page }) => {
  await importOutline(page, SAMPLE);
  const colorButton = page.getByRole('button', { name: 'Color', exact: true });
  await expect(colorButton).toBeDisabled(); // roden har ingen grenfarve
  await node(page, 'A').click();
  await colorButton.click();
  await page.getByRole('button', { name: 'Color: Rose' }).click();
  await expect(page.getByRole('button', { name: 'Color: Rose' })).toHaveCount(0);
  const styles = await page.evaluate(() => {
    const state = window.schemawerk?.store.getState();
    const a = state?.doc.nodes.find((n) => n.text === 'A');
    return a ? state?.doc.styles[a.id] : null;
  });
  expect(styles).toEqual({ color: 'rose' });
  // Efterkommerne arver farven.
  await node(page, 'A1').click();
  await colorButton.click();
  await expect(page.getByRole('button', { name: 'Color: Rose' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('Escape');
  await node(page, 'A').click();
  await colorButton.click();
  await page.getByRole('button', { name: 'Automatic color' }).click();
  const after = await page.evaluate(() => window.schemawerk?.store.getState().doc.styles);
  expect(after).toEqual({});
});

test('zoom, panorering og tilpas til skærm', async ({ page }) => {
  await importOutline(page, SAMPLE);
  const viewport = page.locator('.react-flow__viewport');
  // Vent til lærredet har tilpasset sig det importerede dokument (sker i næste frame).
  await expectViewportSettled(page);
  const before = await viewport.getAttribute('style');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => viewport.getAttribute('style')).not.toBe(before);
  // Efter zoomanimationen (og React Flows forsinkede onMoveEnd) lægges udsnittet på hele pixel med et
  // direkte setViewport, som afbryder et «Fit» klikket imellem. Vent til udsnittet ligger på hele pixel.
  await expectViewportSettled(page);
  await expect.poll(() => viewport.getAttribute('style')).toMatch(/translate\(-?\d+px, -?\d+px\)/);
  await page.getByRole('button', { name: 'Fit' }).click();
  await expect.poll(() => viewport.getAttribute('style')).toBe(before);
  await expect(node(page, 'Projekt')).toBeInViewport();
  await expect(node(page, 'B1')).toBeInViewport();
});
