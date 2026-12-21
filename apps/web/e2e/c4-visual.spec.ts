// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { expectViewportSettled, node, welcome } from './helpers';

const HIDE_TEXT =
  '[data-testid="diagram-node"], [data-testid="diagram-node"] *, svg text { color: transparent !important; } svg text { fill: transparent !important; } [data-testid="diagram-node"] [data-icon] { color: var(--dmx-ink) !important; }';

/**
 * Visuelle referencer af webshoppen på containerniveau og bookingsystemets systemkontekst i lyst og mørkt tema. Teksten skjules, fordi
 * skrifterne gengives forskelligt fra maskine til maskine; CI (Ubuntu 22.04) har egne referencer
 * (`-ci`), lavet i samme Ubuntu-billede med CI's skrifter.
 */
for (const theme of ['light', 'dark'] as const)
  test(`C4: webshoppen på containerniveau (${theme})`, async ({ page }) => {
    await page.addInitScript((value) => {
      localStorage.setItem(
        'schemawerk.preferences',
        JSON.stringify({ theme: value, minimap: 'never' }),
      );
    }, theme);
    await page.goto('/');
    await welcome(page)
      .getByRole('region', { name: 'Examples' })
      .getByRole('group', { name: 'C4 model' })
      .getByRole('button', { name: 'Webshop (C4)', exact: true })
      .click();
    await expect(node(page, 'Webshop')).toBeVisible();
    // Dobbeltklik på systemet går ned til containerniveauet.
    await node(page, 'Webshop').dblclick();
    await expect(node(page, 'API')).toContainText('Handles products and orders');
    await page.getByRole('button', { name: 'Fit', exact: true }).click();
    await expectViewportSettled(page);
    for (const icon of ['user', 'credit-card', 'mail'])
      await expect(page.locator(`[data-icon="lucide:${icon}"] svg`).first()).toBeVisible();

    await page.addStyleTag({ content: HIDE_TEXT });
    const snapshot = `c4-webshop-container-${theme}${process.env.CI ? '-ci' : ''}.png`;
    await expect(page.locator('.react-flow__renderer')).toHaveScreenshot(snapshot, {
      maxDiffPixelRatio: 0.01,
      threshold: 0.2,
    });
  });

for (const theme of ['light', 'dark'] as const)
  test(`C4: bookingsystemets kontekst med afledte relationer (${theme})`, async ({ page }) => {
    await page.addInitScript((value) => {
      localStorage.setItem(
        'schemawerk.preferences',
        JSON.stringify({ theme: value, minimap: 'never' }),
      );
    }, theme);
    await page.goto('/');
    await welcome(page)
      .getByRole('region', { name: 'Examples' })
      .getByRole('group', { name: 'C4 model' })
      .getByRole('button', { name: 'Booking system (C4)', exact: true })
      .click();
    await expect(page.locator('[data-derived]')).toHaveCount(3);
    await page.getByRole('button', { name: 'Fit', exact: true }).click();
    await expectViewportSettled(page);
    await page.addStyleTag({ content: HIDE_TEXT });
    const snapshot = `c4-booking-context-${theme}${process.env.CI ? '-ci' : ''}.png`;
    await expect(page.locator('.react-flow__renderer')).toHaveScreenshot(snapshot, {
      maxDiffPixelRatio: 0.01,
      threshold: 0.2,
    });
  });
