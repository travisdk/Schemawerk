// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { expectViewportSettled, openApp } from './helpers';

/** Nye elementer lander aldrig oven på eksisterende, og de kan ses, med og uden sidepanel. */

const nodes = (page: Page) => page.locator('[data-testid="diagram-node"]');
const panel = (page: Page) => page.getByRole('complementary');

/** F6 fra lærredet til paletten, Tab hen til punktet, Enter, og Escape tilbage til lærredet. */
async function addWithKeyboard(page: Page, name: string) {
  const before = await nodes(page).count();
  await page.keyboard.press('F6');
  await expect(panel(page).locator('[data-pick]').first()).toBeFocused();
  const item = panel(page)
    .getByRole('group', { name: 'Add' })
    .getByRole('button', { name, exact: true });
  for (let i = 0; i < 40; i++) {
    if (await item.evaluate((b) => b === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(item).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => nodes(page).count()).toBeGreaterThan(before);
  await page.keyboard.press('Escape');
  await expectViewportSettled(page);
  // Det nye (markerede) element kan ses på lærredet.
  await expect(page.locator('[data-testid="diagram-node"][data-selected="true"]')).toBeInViewport({
    ratio: 0.99,
  });
}

/** Par af elementer, der overlapper på skærmen. */
function overlaps(page: Page) {
  return nodes(page).evaluateAll((elements) => {
    const boxes = elements.map((e) => ({
      text: e.getAttribute('data-node-text'),
      r: e.getBoundingClientRect(),
    }));
    return boxes.flatMap((a, i) =>
      boxes
        .slice(i + 1)
        .filter(
          (b) =>
            a.r.left < b.r.right - 1 &&
            b.r.left < a.r.right - 1 &&
            a.r.top < b.r.bottom - 1 &&
            b.r.top < a.r.bottom - 1,
        )
        .map((b) => `${a.text} / ${b.text}`),
    );
  });
}

async function addInRow(page: Page, type: string, items: readonly string[]) {
  await openApp(page, type);
  await expectViewportSettled(page);
  await expect(panel(page).getByRole('group', { name: 'Add' })).toBeVisible();
  const before = await nodes(page).count();
  for (const name of items) {
    await addWithKeyboard(page, name);
    expect(await overlaps(page)).toEqual([]);
  }
  await expect(nodes(page)).toHaveCount(before + items.length);
  // Efter «Fit» ses hele diagrammet: intet ligger oven på hinanden.
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expectViewportSettled(page);
  expect(await overlaps(page)).toEqual([]);
}

test('Arkitekturoversigt: tre elementer og en zone fra paletten overlapper ikke', async ({
  page,
}) => {
  await addInRow(page, 'Architecture overview', ['Component', 'Person', 'Component', 'Zone']);
});

test('C4: tre elementer og en grænse fra paletten overlapper ikke', async ({ page }) => {
  await addInRow(page, 'C4 model', ['Person', 'Software system', 'Person', 'Enterprise boundary']);
});

test('Flowchart: tre figurer og en svømmebane fra paletten overlapper ikke', async ({ page }) => {
  await addInRow(page, 'Flowchart', ['Process', 'Document', 'Database', 'Swimlane']);
});

test('UML-klassediagram (uden panel): tre klasser fra menuen overlapper ikke', async ({ page }) => {
  await openApp(page, 'UML class diagram');
  await expectViewportSettled(page);
  await expect(panel(page)).toHaveCount(0);
  const before = await nodes(page).count();
  for (let i = 1; i <= 3; i++) {
    await page.getByRole('button', { name: 'New class', exact: true }).click();
    await expect(nodes(page)).toHaveCount(before + i);
    // Navnet står til redigering; Enter gemmer klassen (Escape ville fortryde den nye).
    const name = page.getByRole('textbox', { name: 'Class name' });
    await expect(name).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(name).toHaveCount(0);
    await expectViewportSettled(page);
    expect(await overlaps(page)).toEqual([]);
  }
});
