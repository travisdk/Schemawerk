// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { node, openApp, readAutosave, useFallbackFileApi } from './helpers';

/**
 * Den huskede placering af koden. Browserens mappevælger kan ikke styres udefra, så den peger på
 * en mappe i browserens eget private filsystem (OPFS): rigtige håndtag, der kan gemmes, flyttes
 * og læses igen.
 */

const dialogOf = (page: Page) => page.getByRole('dialog');
const customer = (extra = '') =>
  `namespace Shop.Domain; public class Customer { public int Id {get;set;} ${extra} }`;

/** Mappevælgeren vælger den mappe i OPFS, som `choose` sidst pegede på. */
async function useOpfsPicker(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showDirectoryPicker', {
      value: async () => {
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle(localStorage.getItem('e2e.folder') ?? '');
      },
    });
  });
}

const choose = (page: Page, folder: string) =>
  page.evaluate((name) => localStorage.setItem('e2e.folder', name), folder);

async function writeCode(page: Page, folder: string, text: string) {
  await page.evaluate(
    async ([name, content]) => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(name ?? '', { create: true });
      const file = await dir.getFileHandle('Shop.cs', { create: true });
      const writable = await file.createWritable();
      await writable.write(content ?? '');
      await writable.close();
    },
    [folder, text],
  );
}

const remove = (page: Page, folder: string) =>
  page.evaluate(async (name) => {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(name, { recursive: true });
  }, folder);

async function openImport(page: Page, item: RegExp | string) {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

async function importCode(page: Page) {
  await openImport(page, /^Code \(C#, TypeScript\)/);
  await dialogOf(page).getByRole('button', { name: 'Choose folder…' }).click();
  await dialogOf(page).getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialogOf(page)).toHaveCount(0);
  await expect(node(page, 'Customer')).toBeVisible();
}

const openUpdate = (page: Page) => openImport(page, 'Update from code…');

async function update(page: Page) {
  await dialogOf(page).getByRole('button', { name: 'Show changes' }).click();
  await dialogOf(page).getByRole('button', { name: 'Update diagram' }).click();
  await expect(dialogOf(page)).toHaveCount(0);
}

test.describe('husket mappehåndtag', () => {
  // WebKit kan ikke skrive i OPFS fra siden; dér huskes kun navnet (testen nedenfor).
  test.skip(({ browserName }) => browserName !== 'chromium');

  test.beforeEach(async ({ page }) => {
    await useOpfsPicker(page);
    await openApp(page, 'UML class diagram');
    await writeCode(page, 'App', customer());
    await choose(page, 'App');
    await importCode(page);
  });

  test('opdaterer uden at spørge og spørger, når mappen er flyttet', async ({ page }) => {
    await writeCode(page, 'App', customer('public string Name {get;set;}'));
    await openUpdate(page);
    await expect(dialogOf(page).getByText('The code is read from App')).toBeVisible();
    await update(page);
    await expect(node(page, 'Customer')).toContainText('Name');

    await writeCode(page, 'Flyttet', customer('public int Points {get;set;}'));
    await remove(page, 'App');
    await openUpdate(page);
    await expect(dialogOf(page).getByRole('alert')).toContainText('could not be read from App');
    await choose(page, 'Flyttet');
    await dialogOf(page).getByRole('button', { name: 'Choose folder…' }).click();
    await update(page);
    await expect(node(page, 'Customer')).toContainText('Points');

    // Også efter en genindlæsning: diagrammet gendannes, og håndtaget ligger i IndexedDB.
    await expect.poll(() => readAutosave(page)).toContain('Points');
    await page.reload();
    await expect(node(page, 'Customer')).toBeVisible();
    await openUpdate(page);
    await expect(dialogOf(page).getByText('The code is read from Flyttet')).toBeVisible();
  });

  test('beder om adgang med ét klik, og placeringen kan glemmes', async ({ page }) => {
    await page.evaluate(() => {
      const proto = FileSystemHandle.prototype as unknown as Record<string, unknown>;
      let granted = false;
      proto.queryPermission = async () => (granted ? 'granted' : 'prompt');
      proto.requestPermission = async () => {
        granted = true;
        return 'granted';
      };
    });
    await openUpdate(page);
    await dialogOf(page).getByRole('button', { name: 'Allow access to “App”' }).click();
    await expect(dialogOf(page).getByText('The code is read from App')).toBeVisible();

    await dialogOf(page).getByRole('button', { name: 'Forget the location' }).click();
    await expect(dialogOf(page).getByText(/read from App|Last read/)).toHaveCount(0);
    await dialogOf(page).getByRole('button', { name: 'Cancel' }).click();
    await openUpdate(page);
    await expect(dialogOf(page).getByRole('button', { name: 'Choose folder…' })).toBeVisible();
    await expect(dialogOf(page).getByText(/read from|Last read/)).toHaveCount(0);
  });
});

test('uden mappehåndtag vises navnet på den mappe, der blev brugt sidst', async ({
  page,
}, testInfo) => {
  await useFallbackFileApi(page);
  const folder = testInfo.outputPath('Butik');
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/Shop.cs`, customer());
  await openApp(page, 'UML class diagram');
  await openImport(page, /^Code \(C#, TypeScript\)/);
  const chooser = page.waitForEvent('filechooser');
  await dialogOf(page).getByRole('button', { name: 'Choose folder…' }).click();
  await (await chooser).setFiles(folder);
  await dialogOf(page).getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialogOf(page)).toHaveCount(0);

  await openUpdate(page);
  await expect(dialogOf(page).getByText('Last read from “Butik”. Choose it again.')).toBeVisible();
});
