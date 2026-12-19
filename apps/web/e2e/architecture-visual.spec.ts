// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { expectViewportSettled, node, welcome } from './helpers';

/**
 * Visuel reference af eksemplet med zoner og ikoner i lyst og mørkt tema. Teksten skjules, fordi
 * skrifterne gengives forskelligt fra maskine til maskine; CI (Ubuntu 22.04) måler dem desuden lidt
 * anderledes og har egne referencer (`-ci`), lavet i samme Ubuntu-billede med CI's skrifter.
 */
for (const theme of ['light', 'dark'] as const)
  test(`arkitekturoversigt med zoner og ikoner (${theme})`, async ({ page }) => {
    await page.addInitScript((value) => {
      localStorage.setItem(
        'schemawerk.preferences',
        JSON.stringify({ theme: value, minimap: 'never' }),
      );
    }, theme);
    await page.goto('/');
    await welcome(page)
      .getByRole('region', { name: 'Examples' })
      .getByRole('group', { name: 'Architecture overview' })
      .getByRole('button', { name: 'Cloud and on-premises', exact: true })
      .click();
    await expect(node(page, 'Order service')).toContainText('Receives orders');
    await page.getByRole('button', { name: 'Fit', exact: true }).click();
    await expectViewportSettled(page);
    for (const icon of ['globe', 'server', 'database', 'warehouse', 'user'])
      await expect(page.locator(`[data-icon="lucide:${icon}"] svg`).first()).toBeVisible();
    await expect(page.getByText('Orders', { exact: true }).first()).toBeVisible();

    await page.addStyleTag({
      content:
        '[data-testid="diagram-node"], [data-testid="diagram-node"] *, svg text { color: transparent !important; } svg text { fill: transparent !important; } [data-testid="diagram-node"] [data-icon] { color: var(--dmx-ink) !important; }',
    });
    const snapshot = `architecture-hybrid-${theme}${process.env.CI ? '-ci' : ''}.png`;
    await expect(page.locator('.react-flow__renderer')).toHaveScreenshot(snapshot, {
      maxDiffPixelRatio: 0.01,
      threshold: 0.2,
    });
  });
