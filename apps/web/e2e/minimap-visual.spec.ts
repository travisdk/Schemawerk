// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { welcome } from './helpers';

/**
 * Visuelle referencer af minikortet for alle indbyggede eksempler i lyst og mørkt tema. Billederne
 * indeholder ingen tekst, så de er stabile på tværs af maskiner. Opdateres med
 * `pnpm --filter @schemawerk/web exec playwright test minimap-visual --update-snapshots` (efter build).
 */
const EXAMPLES = [
  ['Mind map', 'mindmap', ['Weekend trip', 'Project plan']],
  ['UML class diagram', 'class', ['Customer and order', 'Webshop']],
  ['UML use case diagram', 'usecase', ['Café', 'Library system']],
  ['UML state diagram', 'state', ['Door', 'Life of an order']],
  ['UML activity diagram', 'activity', ['Making coffee', 'Order processing']],
  ['UML sequence diagram', 'sequence', ['Buying a coffee', 'Login with token']],
  ['ER diagram', 'er', ['Library database', 'Webshop database']],
] as const;

async function openExample(page: Page, type: string, name: string) {
  await page.goto('/');
  const section = welcome(page).getByRole('region', { name: 'Examples' });
  await section
    .getByRole('group', { name: type })
    .getByRole('button', { name, exact: true })
    .click();
  await expect(page.locator('.dmx-minimap')).toBeVisible();
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
}

for (const theme of ['light', 'dark'] as const)
  test.describe(`minikort, ${theme === 'light' ? 'lyst' : 'mørkt'} tema`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem(
          'schemawerk.preferences',
          JSON.stringify({ theme: value, minimap: 'always' }),
        );
      }, theme);
    });

    for (const [type, slug, names] of EXAMPLES)
      for (const [index, name] of names.entries())
        test(`${type}: ${name}`, async ({ page }) => {
          await openExample(page, type, name);
          // toHaveScreenshot venter til to billeder i træk er ens (zoom og forsinket optegning).
          await page.waitForTimeout(500);
          await expect(page.locator('.dmx-minimap')).toHaveScreenshot(
            `${slug}-${index + 1}-${theme}.png`,
            { maxDiffPixelRatio: 0.01, threshold: 0.2 },
          );
          // Hele hjørnet gemmes med testresultatet, så placeringen ved zoomknapperne kan ses.
          const view = page.viewportSize() ?? { width: 1400, height: 900 };
          await test.info().attach('hjørne', {
            body: await page.screenshot({
              clip: { x: view.width - 420, y: view.height - 300, width: 420, height: 300 },
            }),
            contentType: 'image/png',
          });
        });
  });
