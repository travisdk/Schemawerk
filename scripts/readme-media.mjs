#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Laver skærmbillederne og GIF'en til README i docs/images ud fra de indbyggede eksempler.
// Kræver et webbuild (pnpm build:web), Playwrights Chromium og ffmpeg.

import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = join(ROOT, 'apps/web');
const OUT = join(ROOT, 'docs/images');
const URL = 'http://localhost:4319/';
const { chromium } = createRequire(join(WEB, 'package.json'))('@playwright/test');

/** Skærmbilleder: [filnavn, navnet på eksemplet på velkomstskærmen]. */
const SHOTS = [
  ['readme-class', 'Webshop'],
  ['readme-er', 'Webshop database'],
  ['readme-sequence', 'Login with token'],
  ['readme-activity', 'Order processing'],
  ['readme-mindmap', 'Project plan'],
  ['readme-usecase', 'Library system'],
];

const welcome = (page) => page.getByRole('region', { name: 'Welcome to Schemawerk' });
const nodes = (page) => page.locator('[data-testid="diagram-node"]');

/** To tegnede billeder, ingen animeret zoom i gang, og skrifterne er indlæst. */
async function settled(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  await page.waitForFunction(
    () => !('__transition' in (document.querySelector('.react-flow__renderer') ?? {})),
  );
  // Minikortet tegnes 150 ms efter sidste layoutændring; billedet tages, når siden står stille.
  let previous = await page.screenshot();
  for (let i = 0; i < 20; i++) {
    const current = await page.screenshot();
    if (current.equals(previous)) return;
    previous = current;
  }
}

async function open(browser, viewport) {
  const page = await browser.newPage({ viewport, locale: 'en-US', colorScheme: 'light' });
  await page.addInitScript(() => {
    for (const name of ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker'])
      Object.defineProperty(window, name, { value: undefined });
  });
  await page.goto(URL);
  // Tastaturtippet ligger oven på lærredet og ville dække dele af diagrammerne på billederne.
  await page.addStyleTag({ content: '.dmx-hints { display: none !important; }' });
  await welcome(page).waitFor();
  return page;
}

async function screenshots(browser) {
  for (const [file, example] of SHOTS) {
    const page = await open(browser, { width: 1360, height: 850 });
    await welcome(page)
      .getByRole('button', { name: new RegExp(`^${example}(?! database)`) })
      .click();
    await nodes(page).first().waitFor();
    // Musen væk fra lærredet, så ingen relation viser sine knapper.
    await page.mouse.move(2, 2);
    await settled(page);
    await page.screenshot({ path: join(OUT, `${file}.png`) });
    await page.close();
  }
}

/** En billedtekst nederst, så GIF'en kan forstås uden lyd og forklaring. */
const caption = (page, text) =>
  page.evaluate((value) => {
    let box = document.getElementById('readme-caption');
    if (!box) {
      box = document.createElement('div');
      box.id = 'readme-caption';
      box.style.cssText =
        'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:9999;padding:8px 18px;' +
        'border-radius:8px;background:#17302e;color:#fbfaf7;font:600 16px sans-serif;white-space:nowrap';
    }
    // En åben dialog ligger øverst; teksten lægges i den, så den ikke dækkes.
    (document.querySelector('dialog[open]') ?? document.body).append(box);
    box.textContent = value;
  }, text);

function recorder(dir) {
  const frames = [];
  return {
    frames,
    async add(page, text, seconds) {
      await caption(page, text);
      await settled(page);
      const file = join(dir, `${String(frames.length).padStart(3, '0')}.png`);
      await page.screenshot({ path: file });
      frames.push({ file, seconds });
    },
  };
}

async function importAsEr(page, shot) {
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog');
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choose folder…' }).click();
  await (await chooser).setFiles(join(WEB, 'src/code-shop/v1'));
  await dialog.getByLabel('Database (ER diagram)').check();
  await shot(page, '1. Import C# code with an EF Core model', 2.5);
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  await nodes(page).first().waitFor();
  await shot(page, '2. Tables, keys and relations from the model', 2.5);
}

async function addColumn(page, shot) {
  await page.locator('[data-testid="diagram-node"][data-node-text="Products"]').dblclick();
  const form = page.getByRole('group', { name: 'Entity' });
  await form.getByRole('button', { name: 'Add attribute' }).click();
  await page.keyboard.type('Description: text');
  await shot(page, '3. Add a column in the diagram', 2.5);
  await page.keyboard.press('Control+Enter');
  await form.waitFor({ state: 'detached' });
  await shot(page, '3. Add a column in the diagram', 1.5);
}

async function exportCode(page, shot) {
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: /^Code \(C#, TypeScript\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Export code' });
  await dialog.getByRole('combobox').first().selectOption('csharp-efcore');
  await dialog.getByRole('button', { name: 'Product.cs' }).click();
  const preview = dialog.getByTestId('code-preview');
  await preview.getByText('Description').first().waitFor();
  // Den nye egenskab står nederst i filen.
  await preview.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await shot(page, '4. Export the diagram as EF Core code again', 4);
}

async function gif(browser) {
  const dir = mkdtempSync(join(tmpdir(), 'readme-gif-'));
  const { frames, add } = recorder(dir);
  const page = await open(browser, { width: 1000, height: 760 });
  await importAsEr(page, add);
  await addColumn(page, add);
  await exportCode(page, add);
  await page.close();
  const list = frames.map((f) => `file '${f.file}'\nduration ${f.seconds}\n`).join('');
  writeFileSync(join(dir, 'frames.txt'), `${list}file '${frames.at(-1).file}'\n`);
  const filter = 'split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=none';
  execFileSync('ffmpeg', [
    ...['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'frames.txt')],
    ...['-vf', filter, '-fps_mode', 'vfr', join(OUT, 'readme-efcore.gif')],
  ]);
  if (process.env.KEEP_FRAMES) console.log(`Billederne ligger i ${dir}`);
  else rmSync(dir, { recursive: true, force: true });
}

const server = spawn('pnpm', ['exec', 'vite', 'preview', '--port', '4319', '--strictPort'], {
  cwd: WEB,
  stdio: ['ignore', 'pipe', 'inherit'],
  detached: true,
});
try {
  await new Promise((ready, failed) => {
    server.stdout.on('data', (data) => String(data).includes('4319') && ready());
    server.on('exit', () => failed(new Error('vite preview stoppede')));
  });
  const browser = await chromium.launch();
  await screenshots(browser);
  await gif(browser);
  await browser.close();
  console.log(`Skærmbillederne og GIF'en ligger i ${OUT}`);
} finally {
  process.kill(-server.pid);
}
