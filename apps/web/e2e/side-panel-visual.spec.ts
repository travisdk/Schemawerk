// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { expectViewportSettled, node, openApp } from './helpers';

/**
 * Visuel reference af sidepanelet i lyst og mørkt tema. Teksten skjules, fordi skrifterne gengives
 * forskelligt fra maskine til maskine; CI (Ubuntu 22.04) har egne referencer (`-ci`), lavet i samme
 * Ubuntu-billede med CI's skrifter.
 */
for (const theme of ['light', 'dark'] as const)
  test(`sidepanelet i Arkitekturoversigt (${theme})`, async ({ page }) => {
    await page.addInitScript((value) => {
      localStorage.setItem(
        'schemawerk.preferences',
        JSON.stringify({ theme: value, minimap: 'never' }),
      );
    }, theme);
    await openApp(page, 'Architecture overview');
    await expectViewportSettled(page);
    await node(page, 'Component').click();
    const panel = page.getByRole('complementary');
    // Ikonerne indlæses efter behov.
    await expect(panel.locator('[data-pick] svg')).toHaveCount(3);
    await page.addStyleTag({
      content:
        '.dmx-panel, .dmx-panel * { color: transparent !important; caret-color: transparent !important; } .dmx-panel [data-pick] svg, .dmx-panel [data-pick] svg * { color: var(--dmx-ink) !important; }',
    });
    const snapshot = `side-panel-${theme}${process.env.CI ? '-ci' : ''}.png`;
    await expect(panel).toHaveScreenshot(snapshot, { maxDiffPixelRatio: 0.01, threshold: 0.2 });
  });
