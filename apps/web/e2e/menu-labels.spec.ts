// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';

const TYPES = [
  'UML class diagram',
  'UML use case diagram',
  'UML state diagram',
  'UML activity diagram',
  'UML sequence diagram',
  'ER diagram',
  'Data flow diagram',
];

/** Navne på menupunkter, hvor et ord står over flere linjer (eller klemt til ét bogstav pr. linje). */
function brokenWords(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const broken: string[] = [];
    for (const label of document.querySelectorAll('.dmx-menu-list .dmx-menu-label')) {
      const node = label.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.textContent ?? '';
      for (const match of text.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index ?? 0);
        range.setEnd(node, (match.index ?? 0) + match[0].length);
        if (range.getClientRects().length > 1) broken.push(`${text} → ${match[0]}`);
      }
    }
    return broken;
  });
}

for (const locale of ['en-US', 'da-DK']) {
  test.describe(`menupunkter (${locale})`, () => {
    test.use({ locale });

    for (let k = 0; k <= TYPES.length; k++) {
      test(`intet menupunkts navn brydes midt i et ord (diagramtype ${k})`, async ({ page }) => {
        page.on('dialog', (dialog) => void dialog.accept());
        await page.goto('/');
        await page.locator('main button, [role="region"] button').first().click();
        await expect(page.locator('[data-testid="diagram-node"]').first()).toBeVisible();
        if (k > 0) {
          await page
            .getByRole('button', { name: locale === 'en-US' ? 'New' : 'Ny', exact: true })
            .click();
          await page.getByRole('menu').getByRole('menuitem').nth(k).click();
        }
        await page.locator('[data-testid="diagram-node"]').first().click();
        const menus = page.getByRole('toolbar').locator('button[aria-haspopup]:enabled');
        for (let i = 0; i < (await menus.count()); i++) {
          await menus.nth(i).click();
          await expect(page.locator('.dmx-menu-list')).toBeVisible();
          expect(await brokenWords(page), `${locale} type ${k} menu ${i}`).toEqual([]);
          await page.keyboard.press('Escape');
          await expect(page.locator('.dmx-menu-list')).toHaveCount(0);
        }
      });
    }
  });
}
