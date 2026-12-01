// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  SAMPLE,
  expectOutline,
  importOutline,
  newDocument,
  node,
  openApp,
  outline,
  useFallbackFileApi,
  readAutosave,
} from './helpers';

async function downloadVia(page: Page, action: () => Promise<void>) {
  const pending = page.waitForEvent('download');
  await action();
  const download = await pending;
  const path = await download.path();
  return { name: download.suggestedFilename(), path, content: await readFile(path) };
}

test.describe('uden File System Access API (download og filvælger)', () => {
  test.beforeEach(async ({ page }) => {
    await useFallbackFileApi(page);
    await openApp(page);
  });

  test('gemmer og åbner et dokument', async ({ page }) => {
    await importOutline(page, SAMPLE);
    await node(page, 'A').click();
    await page.keyboard.press(' ');

    const saved = await downloadVia(page, () => page.keyboard.press('Control+s'));
    expect(saved.name).toBe('Projekt.swerk');
    const json = JSON.parse(saved.content.toString('utf8'));
    expect(json.format).toBe('schemawerk');
    expect(json.schemaVersion).toBe(3);
    expect(json.diagramType).toBe('mindmap');
    await expect(page.getByTestId('document-title')).toHaveText('Projekt.swerk');
    await expect(page.getByLabel('Unsaved changes')).toHaveCount(0);

    await newDocument(page, 'Mind map');
    await expectOutline(page, '# Central idea\n');

    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Control+o');
    await (
      await chooser
    ).setFiles({
      name: saved.name,
      mimeType: 'application/json',
      buffer: saved.content,
    });
    await expectOutline(page, SAMPLE);
    await expect(node(page, 'A1')).toHaveCount(0); // foldet tilstand er bevaret
    await expect(page.getByTestId('document-title')).toHaveText('Projekt.swerk');
  });

  test('viser en fejl for en ugyldig fil og beholder dokumentet', async ({ page }) => {
    await importOutline(page, SAMPLE);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Open' }).click();
    await (
      await chooser
    ).setFiles({
      name: 'forkert.swerk',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"schemawerk","schemaVersion":99}'),
    });
    await expect(page.getByRole('status')).toContainText('newer version');
    await expectOutline(page, SAMPLE);
  });

  test('åbner en .diagrammix-fil fra før omdøbningen og gemmer den som .swerk', async ({
    page,
  }) => {
    await importOutline(page, SAMPLE);
    const current = await downloadVia(page, () => page.keyboard.press('Control+s'));
    // Samme dokument i det gamle format (format "diagrammix", schemaVersion 1).
    const old = JSON.parse(current.content.toString('utf8'));
    old.format = 'diagrammix';
    old.schemaVersion = 1;
    await newDocument(page, 'Mind map');

    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Control+o');
    const picker = await chooser;
    // Filvælgeren tilbyder både den nye og den gamle endelse.
    expect(await picker.element().getAttribute('accept')).toBe('.swerk,.diagrammix');
    await picker.setFiles({
      name: 'gammel-plan.diagrammix',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(old)),
    });
    await expectOutline(page, SAMPLE);
    await expect(page.getByTestId('document-title')).toHaveText('gammel-plan.diagrammix');

    const saved = await downloadVia(page, () => page.keyboard.press('Control+s'));
    expect(saved.name).toBe('gammel-plan.swerk');
    const json = JSON.parse(saved.content.toString('utf8'));
    expect(json).toMatchObject({ format: 'schemawerk', schemaVersion: 3, diagramType: 'mindmap' });
    await expect(page.getByTestId('document-title')).toHaveText('gammel-plan.swerk');
    await expect(page.getByRole('status')).toContainText('new format as gammel-plan.swerk');
  });

  test('eksporterer til Markdown-outline', async ({ page }) => {
    await importOutline(page, SAMPLE);
    await page.getByRole('button', { name: 'Export' }).click();
    const md = await downloadVia(page, () =>
      page.getByRole('menuitem', { name: /Markdown outline/ }).click(),
    );
    expect(md.name).toBe('Projekt.md');
    expect(md.content.toString('utf8')).toBe(SAMPLE);
  });

  test('eksporterer til SVG og PNG', async ({ page }) => {
    await importOutline(page, SAMPLE);
    await page.getByRole('button', { name: 'Export' }).click();
    const svg = await downloadVia(page, () => page.getByRole('menuitem', { name: /SVG/ }).click());
    expect(svg.name).toBe('Projekt.svg');
    const svgText = svg.content.toString('utf8');
    expect(svgText).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    for (const text of ['Projekt', 'A1', 'B1', 'D']) expect(svgText).toContain(`>${text}</text>`);

    await page.getByRole('button', { name: 'Export' }).click();
    const png = await downloadVia(page, () => page.getByRole('menuitem', { name: /PNG/ }).click());
    expect(png.name).toBe('Projekt.png');
    expect([...png.content.subarray(0, 8)]).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    expect(png.content.length).toBeGreaterThan(2000);
  });
});

test.describe('med File System Access API', () => {
  test('Gem skriver til samme fil uden ny dialog, og Åbn læser den', async ({ page }) => {
    await page.addInitScript(() => {
      const files = new Map<string, string>();
      const calls = { save: 0, open: 0 };
      const handle = (name: string) => ({
        name,
        kind: 'file',
        async getFile() {
          return new File([files.get(name) ?? ''], name);
        },
        async createWritable() {
          const chunks: BlobPart[] = [];
          return {
            async write(data: BlobPart) {
              chunks.push(data);
            },
            async close() {
              files.set(name, await new Blob(chunks).text());
            },
          };
        },
      });
      Object.assign(window, {
        __fsa: { files, calls },
        showSaveFilePicker: async (options: { suggestedName?: string }) => {
          calls.save++;
          return handle(options.suggestedName ?? 'x.swerk');
        },
        showOpenFilePicker: async () => {
          calls.open++;
          return [handle([...files.keys()][0] ?? 'x')];
        },
      });
    });
    await openApp(page);
    await importOutline(page, SAMPLE);
    await page.keyboard.press('Control+s');
    await expect(page.getByTestId('document-title')).toHaveText('Projekt.swerk');

    await node(page, 'D').click();
    await page.keyboard.press('Tab');
    await page.keyboard.type('D1');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Unsaved changes')).toBeVisible();
    await page.keyboard.press('Control+s');
    await expect(page.getByLabel('Unsaved changes')).toHaveCount(0);

    const state = await page.evaluate(() => {
      const fsa = (
        window as unknown as { __fsa: { files: Map<string, string>; calls: { save: number } } }
      ).__fsa;
      return { saves: fsa.calls.save, text: fsa.files.get('Projekt.swerk') ?? '' };
    });
    expect(state.saves).toBe(1);
    expect(JSON.parse(state.text).nodes.some((n: { text: string }) => n.text === 'D1')).toBe(true);

    await newDocument(page, 'Mind map');
    await expectOutline(page, '# Central idea\n');
    await page.getByRole('button', { name: 'Open' }).click();
    await expect.poll(() => outline(page)).toContain('  - D1');
  });
});

test('autosave gendanner dokumentet efter genindlæsning', async ({ page }) => {
  await openApp(page);
  await importOutline(page, SAMPLE);
  await node(page, 'C').click();
  await page.keyboard.type('Gemt automatisk');
  await page.keyboard.press('Enter');
  const expected = SAMPLE.replace('- C\n', '- Gemt automatisk\n');
  await expectOutline(page, expected);
  // Autosave er debounced og skriver til IndexedDB; vent på at det er der, før der genindlæses.
  await expect.poll(() => readAutosave(page)).toContain('Gemt automatisk');
  await page.reload();
  await expect(node(page, 'Gemt automatisk')).toBeVisible();
  await expectOutline(page, expected);
});

test('indsætter en Markdown-outline fra udklipsholderen under det valgte emne', async ({
  page,
}) => {
  await openApp(page);
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', '- Indsat\n  - Dybere\n- Også indsat');
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
  });
  await expectOutline(page, '# Central idea\n- Indsat\n  - Dybere\n- Også indsat\n');
  await page.keyboard.press('Control+z');
  await expectOutline(page, '# Central idea\n');
});
