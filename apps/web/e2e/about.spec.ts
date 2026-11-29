// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test } from '@playwright/test';
import { openApp, welcome } from './helpers';

const COPYRIGHT = 'Copyright (c) 2026 Henrik Juhl. All rights reserved.';

test('Om-dialogen fra værktøjslinjen viser version, copyright og tredjepartslicenser', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'About Schemawerk' }).click();
  const dialog = page.getByRole('dialog', { name: 'About Schemawerk' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(COPYRIGHT);
  await expect(dialog).toContainText(/Version \d+\.\d+\.\d+/);

  await dialog.getByRole('button', { name: 'Third-party licenses' }).click();
  const licenses = dialog.getByLabel('Third-party licenses');
  await expect(licenses).toContainText('Third-party software notices and licenses');
  await expect(licenses).toContainText('react-dom');
  await expect(licenses).toContainText('SIL OPEN FONT LICENSE');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('Om-dialogen kan åbnes fra velkomstskærmen, og licensfilerne ligger i buildet', async ({
  page,
}) => {
  await page.goto('/');
  await expect(welcome(page)).toContainText(COPYRIGHT);
  await welcome(page).getByRole('button', { name: 'About Schemawerk' }).click();
  const dialog = page.getByRole('dialog', { name: 'About Schemawerk' });
  await expect(dialog).toContainText(COPYRIGHT);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);

  for (const file of ['THIRD_PARTY_LICENSES.txt', 'LICENSE.txt']) {
    const response = await page.request.get(`/${file}`);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain('Henrik Juhl');
  }
});
