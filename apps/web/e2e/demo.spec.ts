// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { expect, test, type Page } from '@playwright/test';
import { useFallbackFileApi, welcome } from './helpers';

/**
 * Webdemoen, som den ligger på websitet (under /app/): alle filer findes, og intet hentes fra
 * eller sendes til andre adresser end demoens egen. Det er grundlaget for det, README lover.
 */
const ORIGIN = 'http://localhost:4318';
const DEMO = `${ORIGIN}/app/`;

/** Alt netværk uden for egen adresse og alt, der ikke lykkes, samles. */
function watch(page: Page) {
  const outside: string[] = [];
  const failed: string[] = [];
  const paths = new Set<string>();
  page.context().on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return;
    if (url.origin !== ORIGIN || request.method() !== 'GET') {
      outside.push(`${request.method()} ${url.href}`);
    }
    paths.add(url.pathname);
  });
  page.context().on('response', (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
  });
  page.on('websocket', (socket) => outside.push(socket.url()));
  page.on('pageerror', (error) => failed.push(error.message));
  return { outside, failed, paths };
}

test.beforeEach(async ({ page }) => {
  await useFallbackFileApi(page);
});

async function open(page: Page) {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto(DEMO);
  await expect(welcome(page)).toBeVisible();
}

const home = (page: Page) => page.getByRole('button', { name: 'Start page' }).click();
const nodes = (page: Page) => page.locator('[data-testid="diagram-node"]');

test('demoen siger, at den er en demo og under udvikling, uden links til sider der ikke findes', async ({
  page,
}) => {
  await open(page);
  const notice = page.getByRole('contentinfo');
  await expect(notice).toContainText('Demo: documents are only saved in this browser.');
  await expect(notice).toContainText('Schemawerk 1.0 beta 5 is work in progress');
  await expect(notice.getByRole('link')).toHaveCount(0);
});

test('alle diagramtyper, kodeimport, PDF og licenser uden et eneste kald udad', async ({
  page,
}) => {
  const seen = watch(page);
  await open(page);

  const types = [
    'Mind map',
    'UML class diagram',
    'UML use case diagram',
    'UML state diagram',
    'UML activity diagram',
    'UML sequence diagram',
    'ER diagram',
    'Data flow diagram',
    'Architecture overview',
  ];
  for (const type of types) {
    await welcome(page).getByRole('button', { name: type, exact: true }).click();
    await expect(nodes(page).first()).toBeVisible();
    await home(page);
  }

  // Eksemplet fra C#-kode: opdatering fra kode henter parseren (wasm).
  await welcome(page)
    .getByRole('button', { name: /Web shop from C# code/ })
    .click();
  await expect(nodes(page).first()).toBeVisible();
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: 'Update from code…' }).click();
  const update = page.getByRole('dialog');
  await update.getByRole('button', { name: 'Use version 2 of the example' }).click();
  await update.getByRole('button', { name: 'Show changes' }).click();
  await update.getByRole('button', { name: 'Update diagram' }).click();
  await expect(update).toHaveCount(0);

  // PDF henter skrifterne.
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: /^PDF/ }).click();
  const pdf = page.getByRole('dialog');
  const download = page.waitForEvent('download');
  await pdf.getByRole('button', { name: 'Save PDF' }).click();
  await download;
  await page.keyboard.press('Escape');
  await expect(pdf).toHaveCount(0);

  await page.getByRole('button', { name: 'About Schemawerk' }).click();
  const about = page.getByRole('dialog', { name: 'About Schemawerk' });
  await expect(about).toContainText('Version 1.0 beta 5');
  await expect(about).toContainText('work in progress');
  await about.getByRole('button', { name: 'Third-party licenses' }).click();
  await expect(about.getByLabel('Third-party licenses')).toContainText('react-dom');

  expect(seen.outside).toEqual([]);
  expect(seen.failed).toEqual([]);
  // Alt ligger under /app/, og de tunge dele blev faktisk hentet undervejs.
  expect([...seen.paths].filter((path) => !path.startsWith('/app/'))).toEqual([]);
  expect([...seen.paths].some((path) => path.endsWith('.wasm'))).toBe(true);
  expect([...seen.paths].some((path) => path.endsWith('.ttf'))).toBe(true);
});

test('demoens filer har ingen source maps', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', (response) => {
    if (/\.(js|css)$/.test(response.url())) scripts.push(response.url());
  });
  await open(page);
  expect(scripts.length).toBeGreaterThan(0);
  for (const url of scripts) {
    expect((await (await page.request.get(url)).text()).includes('//# sourceMappingURL=')).toBe(
      false,
    );
    // Vite preview svarer med index.html for ukendte stier, så et map ville være JSON.
    const map = await page.request.get(`${url}.map`);
    expect(map.headers()['content-type'] ?? '').not.toContain('json');
  }
});
