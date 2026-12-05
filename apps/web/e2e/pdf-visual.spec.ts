// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { useFallbackFileApi, welcome } from './helpers';
import { openExample, openFromMenu, savePdf } from './pdf-helpers';

/**
 * PDF'ens første side rasteriseres (pdftoppm fra poppler-utils) og sammenlignes med PNG-eksporten
 * af samme diagram. Begge beskæres til tegningen og skaleres til samme bredde. PDF'en måler teksten
 * med den indlejrede skrift og PNG'en med systemets, så der tillades en lille forskel.
 */
const CASES = [
  ['UML class diagram', 'Webshop'],
  ['UML activity diagram', 'Order processing'],
  ['ER diagram', 'Webshop database'],
] as const;

/** Uden pdftoppm springes sammenligningerne over (global-setup.ts siger hvad der skal installeres). */
const noPoppler = Boolean(spawnSync('pdftoppm', ['-v']).error);

async function exportPng(page: Page): Promise<Buffer> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(() => void window.schemawerk?.exportAs('png')),
  ]);
  return readFile(await download.path());
}

/** Sideopsætning i 100 % på et ark, der er større end diagrammet (PNG'en er 2 × diagrammet). */
async function roomyPaper(page: Page, png: Buffer) {
  const mm = (pixels: number) => Math.ceil((pixels / 2 / 96) * 25.4) + 60;
  await page.evaluate(
    (setup) => localStorage.setItem('schemawerk.pageSetup', JSON.stringify(setup)),
    {
      paper: 'custom',
      customWidth: mm(png.readUInt32BE(16)),
      customHeight: mm(png.readUInt32BE(20)),
      margins: { top: 0, right: 0, bottom: 0, left: 0 },
      scaling: 'actual',
    },
  );
}

async function rasterizedPdf(page: Page): Promise<Buffer> {
  await openFromMenu(page, 'PDF…');
  const download = await savePdf(page);
  const pdf = test.info().outputPath('page.pdf');
  await writeFile(pdf, await readFile(await download.path()));
  const out = test.info().outputPath('page');
  execFileSync('pdftoppm', ['-r', '192', '-png', '-singlefile', pdf, out]);
  return readFile(`${out}.png`);
}

/** Beskærer begge billeder til tegningen og måler forskellen på en fælles størrelse. */
function compare(page: Page, first: Buffer, second: Buffer) {
  return page.evaluate(
    async (images) => {
      const load = async (data: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d', {
          willReadFrequently: true,
        }) as CanvasRenderingContext2D;
        context.fillStyle = '#fff';
        context.fillRect(0, 0, image.width, image.height);
        context.drawImage(image, 0, 0);
        const frame = context.getImageData(0, 0, image.width, image.height);
        const pixels = frame.data;
        // PNG-eksporten har diagrammets tonede baggrund; på papiret er den hvid.
        const paper = [pixels[0] ?? 0, pixels[1] ?? 0, pixels[2] ?? 0];
        for (let i = 0; i < pixels.length; i += 4)
          if (paper.every((value, c) => Math.abs((pixels[i + c] ?? 0) - value) <= 2))
            pixels.fill(255, i, i + 3);
        context.putImageData(frame, 0, 0);
        let [left, top, right, bottom] = [image.width, image.height, 0, 0];
        for (let y = 0; y < image.height; y++)
          for (let x = 0; x < image.width; x++) {
            const i = (y * image.width + x) * 4;
            if ((pixels[i] ?? 0) + (pixels[i + 1] ?? 0) + (pixels[i + 2] ?? 0) > 720) continue;
            [left, top] = [Math.min(left, x), Math.min(top, y)];
            [right, bottom] = [Math.max(right, x + 1), Math.max(bottom, y + 1)];
          }
        return { canvas, left, top, width: right - left, height: bottom - top };
      };
      const [a, b] = [await load(images[0] ?? ''), await load(images[1] ?? '')];
      const width = 400;
      const height = Math.round((width * a.height) / a.width);
      const shrink = (part: typeof a) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', {
          willReadFrequently: true,
        }) as CanvasRenderingContext2D;
        context.imageSmoothingQuality = 'high';
        context.drawImage(
          part.canvas,
          part.left,
          part.top,
          part.width,
          part.height,
          0,
          0,
          width,
          height,
        );
        return context.getImageData(0, 0, width, height).data;
      };
      const [x, y] = [shrink(a), shrink(b)];
      let total = 0;
      let different = 0;
      for (let i = 0; i < x.length; i += 4) {
        const diff =
          (Math.abs((x[i] ?? 0) - (y[i] ?? 0)) +
            Math.abs((x[i + 1] ?? 0) - (y[i + 1] ?? 0)) +
            Math.abs((x[i + 2] ?? 0) - (y[i + 2] ?? 0))) /
          3;
        total += diff;
        if (diff > 48) different++;
      }
      return {
        mean: total / (width * height),
        share: different / (width * height),
        widthRatio: b.width / a.width,
        heightRatio: b.height / a.height,
      };
    },
    [first.toString('base64'), second.toString('base64')],
  );
}

for (const [type, name] of CASES)
  test(`PDF-siden ligner PNG-eksporten: ${name}`, async ({ page }) => {
    test.skip(noPoppler, 'kræver pdftoppm fra poppler-utils');
    await useFallbackFileApi(page);
    await openExample(page, type, name);
    const png = await exportPng(page);
    await roomyPaper(page, png);
    const pdf = await rasterizedPdf(page);
    const result = await compare(page, png, pdf);
    await test.info().attach('png', { body: png, contentType: 'image/png' });
    await test.info().attach('pdf', { body: pdf, contentType: 'image/png' });
    console.log(name, JSON.stringify(result));
    // PDF'en er i samme størrelse (2 pixels pr. diagrampixel) og ser ens ud.
    expect(Math.abs(result.widthRatio - 1)).toBeLessThan(0.02);
    expect(Math.abs(result.heightRatio - 1)).toBeLessThan(0.02);
    expect(result.mean).toBeLessThan(4);
    expect(result.share).toBeLessThan(0.025);
  });

test('sammenligningen opdager to forskellige diagrammer', async ({ page }) => {
  await useFallbackFileApi(page);
  await openExample(page, 'UML class diagram', 'Webshop');
  const first = await exportPng(page);
  await page.getByRole('button', { name: 'Start page' }).click();
  await welcome(page)
    .getByRole('region', { name: 'Examples' })
    .getByRole('group', { name: 'ER diagram' })
    .getByRole('button', { name: 'Webshop database', exact: true })
    .click();
  const result = await compare(page, first, await exportPng(page));
  expect(result.share).toBeGreaterThan(0.05);
});
