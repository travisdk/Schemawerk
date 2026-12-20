// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { expectViewportSettled } from './helpers';
import { openExample } from './pdf-helpers';

/**
 * Visuelle referencer af flowchart-eksemplerne i lyst og mørkt tema. Teksten skjules, fordi
 * skrifterne gengives forskelligt fra maskine til maskine; CI (Ubuntu 22.04) har egne referencer
 * (`-ci`), lavet i samme Ubuntu-billede med CI's skrifter.
 */
for (const theme of ['light', 'dark'] as const)
  for (const [name, example] of [
    ['login', 'Login'],
    ['orders', 'Order to parcel'],
  ] as const)
    test(`Flowchart: ${example} (${theme})`, async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem(
          'schemawerk.preferences',
          JSON.stringify({ theme: value, minimap: 'never' }),
        );
      }, theme);
      await openExample(page, 'Flowchart', example);
      await page.getByRole('button', { name: 'Fit', exact: true }).click();
      await expectViewportSettled(page);
      await page.addStyleTag({
        content:
          '[data-testid="diagram-node"], [data-testid="diagram-node"] *, svg text { color: transparent !important; } svg text { fill: transparent !important; }',
      });
      const snapshot = `flowchart-${name}-${theme}${process.env.CI ? '-ci' : ''}.png`;
      await expect(page.locator('.react-flow__renderer')).toHaveScreenshot(snapshot, {
        maxDiffPixelRatio: 0.01,
        threshold: 0.2,
      });
    });
