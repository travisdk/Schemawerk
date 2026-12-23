// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import assert from 'node:assert/strict';
import type { ChildProcess } from 'node:child_process';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  chooseFile,
  closeDialogs,
  missingTools,
  Session,
  startDriver,
  waitFor,
  x11,
} from './driver.ts';

/**
 * PDF og udskrift i den rigtige desktop-app: dialogen, de indlejrede skrifter under appens CSP,
 * GTK's gem-dialog og GTK's udskriftsdialog ("Print to File"). run-headless.ts spærrer for
 * rigtige printere og giver appen sine egne mapper til indstillinger og data.
 */

const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, '../src-tauri/target/debug/schemawerk-desktop');
const PORT = 4444;
const DIR = join(homedir(), '.cache', 'schemawerk-desktop-e2e', `pdf-${Date.now()}`);

const missing = missingTools(APP);
if (spawnSync('which', ['pdfinfo'], { stdio: 'ignore' }).status !== 0)
  missing.push('pdfinfo og pdftotext (apt install poppler-utils)');
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const pdfText = (path: string) => execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' });
const pdfInfo = (path: string) => {
  const info = execFileSync('pdfinfo', [path], { encoding: 'utf8' });
  return {
    pages: Number(/Pages:\s+(\d+)/.exec(info)?.[1]),
    size: /Page size:\s+([\d.]+ x [\d.]+)/.exec(info)?.[1],
  };
};

describe(
  'PDF og udskrift',
  { skip: missing.length ? `mangler ${missing.join(', ')}` : false },
  () => {
    let driver: ChildProcess | undefined;
    let session: Session;
    let pid = 0;
    let main = '';

    async function launch() {
      session = await Session.create(`http://127.0.0.1:${PORT}`, APP);
      await waitFor('editor-API', () =>
        session.execute<boolean>('return Boolean(window.schemawerk)'),
      );
      pid = Number(execFileSync('pgrep', ['-n', '-f', APP], { encoding: 'utf8' }).trim());
      main = await waitFor('hovedvindue', () => x11.windows(pid)[0]);
    }

    async function openWebshop() {
      // Efter en genstart kan appen stå på velkomstskærmen eller i det gendannede dokument.
      if (await session.execute<boolean>("return Boolean(document.querySelector('.dmx-welcome'))"))
        await session.click(await session.find('.dmx-welcome-card', 'UML class diagram'));
      await session.click(await session.find('button', 'Examples'));
      await session.click(await session.find('[role=menuitem]', 'Webshop'));
      await waitFor('eksemplet', () =>
        session.execute<boolean>(
          "return window.schemawerk.store.getState().doc.metadata.title === 'Webshop'",
        ),
      );
    }

    async function openDialog() {
      x11.activate(main);
      x11.key('ctrl+p');
      await session.find('[role=dialog] .dmx-preview-page');
    }

    const closeDialog = async () =>
      session.click(await session.find('[role=dialog] button', 'Close'));

    /** Sætter et felt ud fra dets etiket, så React ser ændringen. */
    const field = (label: string, value: string) =>
      session.execute(
        `const [label, value] = arguments;
       const found = [...document.querySelectorAll('[role=dialog] label')]
         .find((l) => l.textContent.trim() === label);
       const el = document.getElementById(found.htmlFor);
       const proto = el.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement;
       Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, value);
       el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
       return true;`,
        [label, value],
      );
    const fieldValue = (label: string) =>
      session.execute<string>(
        `const found = [...document.querySelectorAll('[role=dialog] label')]
         .find((l) => l.textContent.trim() === arguments[0]);
       return document.getElementById(found.htmlFor).value;`,
        [label],
      );
    const summary = (expected: RegExp) =>
      waitFor(`forhåndsvisningen ${expected}`, async () => {
        const text = await session.execute<string>(
          "return document.querySelector('.dmx-preview-summary')?.textContent ?? ''",
        );
        return expected.test(text) ? text : null;
      });

    /** Trykker "Save PDF" og venter på GTK's gem-dialog. */
    async function startSave(): Promise<string[]> {
      const known = x11.windows(pid);
      await session.click(await session.find('[role=dialog] button', 'Save PDF'));
      return known;
    }

    before(async () => {
      mkdirSync(DIR, { recursive: true });
      driver = await startDriver(PORT);
      await launch();
      await openWebshop();
    });

    afterEach(() => closeDialogs(pid));

    after(async () => {
      await session?.close().catch(() => undefined);
      driver?.kill();
      rmSync(DIR, { recursive: true, force: true });
    });

    it('Ctrl+P åbner dialogen, forhåndsvisningen følger indstillingerne, og PDF’en gemmes', async () => {
      await openDialog();
      await field('Page size', 'a4');
      await field('Scale', 'fit');
      await summary(/^1 page, 297 × 210 mm/);
      await field('Page size', 'a5');
      await field('Scale', 'percent');
      await field('Percent', '150');
      await summary(/^9 pages \(3 × 3\), 210 × 148 mm/);

      const path = join(DIR, 'webshop.pdf');
      await chooseFile(pid, await startSave(), path, 'save');
      await waitFor('PDF-filen', () => existsSync(path) && readFileSync(path).length > 1000);
      assert.equal(pdfInfo(path).size, '595.276 x 419.528');
      assert.match(pdfText(path), /OrderStatus/);
      await waitFor('dialogen lukker efter gem', () =>
        session.execute<boolean>("return !document.querySelector('[role=dialog]')"),
      );
    });

    it('overskriver ikke en eksisterende fil uden at spørge', async () => {
      const path = join(DIR, 'findes.pdf');
      writeFileSync(path, 'gammel');
      await openDialog();
      const known = await startSave();
      const save = await waitFor('gem-dialog', () =>
        x11.windows(pid).find((w) => !known.includes(w)),
      );
      x11.activate(save);
      await sleep(400);
      x11.key('ctrl+a');
      x11.type(path);
      await sleep(250);
      x11.key('Return');
      // GTK spørger "vil du erstatte?"; Escape afviser, og et mere lukker gem-dialogen.
      await sleep(800);
      assert.ok(x11.windows(pid).includes(save), 'gem-dialogen lukkede uden at spørge');
      x11.key('Escape');
      await sleep(500);
      x11.key('Escape');
      await waitFor('dialogen lukker', () => !x11.windows(pid).includes(save));
      assert.equal(readFileSync(path, 'utf8'), 'gammel');
      await closeDialog();
    });

    it('husker indstillingerne, når appen startes igen', async () => {
      await session.close();
      await launch();
      await openWebshop();
      await openDialog();
      assert.equal(await fieldValue('Page size'), 'a5');
      assert.equal(await fieldValue('Scale'), 'percent');
      assert.equal(await fieldValue('Percent'), '150');
      await closeDialog();
    });

    it('udskriver gennem GTK’s dialog med samme papir og sidetal som PDF’en', async (t) => {
      // Sikkerhedsnet: der må aldrig kunne udskrives på en rigtig printer.
      assert.equal(process.env.CUPS_SERVER, '/nonexistent/cups.sock');
      const output = join(process.env.SCHEMAWERK_PRINT_DIR ?? '', 'output.pdf');
      for (const orientation of ['landscape', 'portrait'] as const) {
        await t.test(orientation, async () => {
          rmSync(output, { force: true });
          await openDialog();
          await field('Orientation', orientation);
          await field('Percent', '100');
          await field('Percent', '150');
          const shown = await summary(
            orientation === 'landscape' ? /pages .*210 × 148 mm/ : /pages .*148 × 210 mm/,
          );
          const expected = Number(/^(\d+) pages/.exec(shown)?.[1]);
          const known = x11.windows(pid);
          await session.click(await session.find('[role=dialog] button', 'Print'));
          const dialog = await waitFor('udskriftsdialog', () =>
            x11.windows(pid).find((w) => !known.includes(w)),
          );
          assert.equal(x11.name(dialog), 'Print');
          await sleep(1200);
          printToFile(dialog);
          await waitFor('dialogen lukker', () => !x11.windows(pid).includes(dialog), 30_000);
          await waitFor(
            'udskriften',
            () => existsSync(output) && pdfText(output).includes('Order'),
          );
          // Liggende sider ligger drejet på stående papir (se printing.rs).
          assert.equal(pdfInfo(output).pages, expected);
          assert.match(pdfInfo(output).size ?? '', /^(419|420)[.\d]* x (595|596)/);
          await waitFor('udskriftssiderne fjernes', () =>
            session.execute<boolean>("return !document.getElementById('dmx-print-root')"),
          );
          await closeDialog();
        });
      }
    });

    /** Vælger "Print to File" øverst i listen og trykker "Print" nederst til højre. */
    function printToFile(dialog: string): void {
      const geometry = x11.run('getwindowgeometry', '--shell', dialog);
      const at = (name: string) => Number(new RegExp(`${name}=(\\d+)`).exec(geometry)?.[1]);
      const click = (x: number, y: number) =>
        x11.run('mousemove', String(at('X') + x), String(at('Y') + y), 'click', '1');
      click(80, 88);
      execFileSync('sleep', ['0.8']);
      click(at('WIDTH') - 56, at('HEIGHT') - 29);
    }
  },
);
