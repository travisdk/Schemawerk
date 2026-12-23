// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import assert from 'node:assert/strict';
import type { ChildProcess } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  chooseDirectory,
  chooseFile,
  closeDialogs,
  missingTools,
  Session,
  startDriver,
  waitFor,
  x11,
} from './driver.ts';

/**
 * Den huskede kildemappe og linjevalget i den rigtige desktop-app, også efter en genstart. Appen
 * får sin egen hjemmemappe, så testen hverken rører brugerens filer eller indstillinger.
 */

const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, '../src-tauri/target/debug/schemawerk-desktop');
const PORT = 4444;
const missing = missingTools(APP);

const code = (members: string) =>
  `namespace Shop.Domain; public class Customer { public int Id {get;set;} ${members} }`;
const MANY = `@startuml\n${Array.from({ length: 151 }, (_, i) => `class C${i}`).join('\n')}\n@enduml`;

describe(
  'kildemappe og linjevalg',
  { skip: missing.length ? `mangler ${missing.join(', ')}` : false },
  () => {
    let driver: ChildProcess | undefined;
    let session: Session;
    let pid = 0;
    const home = mkdtempSync(join(tmpdir(), 'schemawerk-home-'));
    const project = join(home, 'shop');
    const source = join(project, 'src');
    const moved = join(home, 'flyttet');

    async function launch() {
      session = await Session.create(`http://127.0.0.1:${PORT}`, APP);
      await waitFor('editor-API', () =>
        session.execute<boolean>('return Boolean(window.schemawerk)'),
      );
      pid = Number(execFileSync('pgrep', ['-n', '-f', APP], { encoding: 'utf8' }).trim());
      await waitFor('hovedvindue', () => x11.windows(pid)[0]);
    }

    const restart = async () => {
      await session.close();
      await launch();
      await newClassDiagram();
    };
    const click = async (css: string, text?: string) =>
      session.click(await session.find(css, text));
    const newClassDiagram = () => click('.dmx-welcome-card', 'UML class diagram');
    const pageText = () => session.execute<string>('return document.body.textContent');
    const shows = (text: string) =>
      waitFor(`teksten "${text}"`, async () => (await pageText()).includes(text));
    const dialogClosed = () =>
      waitFor('dialogen lukker', () =>
        session.execute<boolean>("return !document.querySelector('[role=dialog]')"),
      );
    async function importMenu(item: string) {
      await click('button', 'Import');
      await click('[role=menuitem]', item);
    }
    /** Trykker på knappen og vælger stien i den native dialog, den åbner. */
    async function pick(
      css: string,
      text: string | undefined,
      path: string,
      kind: 'open' | 'save' | 'dir',
    ) {
      const known = x11.windows(pid);
      await click(css, text);
      if (kind === 'dir') await chooseDirectory(pid, known, path);
      else await chooseFile(pid, known, path, kind);
    }
    async function save(path: string) {
      await pick('button[aria-label="Save"]', undefined, path, 'save');
      await shows('Saved');
    }
    const open = (path: string) => pick('button[aria-label="Open"]', undefined, path, 'open');
    async function update() {
      await click('[role=dialog] button', 'Show changes');
      await click('[role=dialog] button', 'Update diagram');
      await dialogClosed();
    }
    const nodeShows = (text: string) =>
      waitFor(`elementet med ${text}`, () =>
        session.execute<boolean>(
          `return [...document.querySelectorAll('[data-testid="diagram-node"]')]
             .some((n) => n.textContent.includes(arguments[0]));`,
          [text],
        ),
      );

    before(async () => {
      mkdirSync(source, { recursive: true });
      writeFileSync(join(source, 'Shop.cs'), code(''));
      driver = await startDriver(PORT, { HOME: home });
      await launch();
      await newClassDiagram();
    });

    // En fejlet test må ikke efterlade en native dialog eller appens egen dialog til den næste.
    afterEach(async () => {
      await closeDialogs(pid);
      // Appens dialoger lytter efter Escape på vinduet.
      await session.execute(
        `if (document.querySelector('[role=dialog]'))
           window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
         return true;`,
      );
      await dialogClosed();
    });

    after(async () => {
      await session?.close().catch(() => undefined);
      driver?.kill();
      rmSync(home, { recursive: true, force: true });
    });

    it('gemmer kun en relativ sti i .swerk-filen', async () => {
      await importMenu('Code (C#, TypeScript)');
      await pick('[role=dialog] button', 'Choose folder', source, 'dir');
      await click('[role=dialog] button', 'Import');
      await dialogClosed();
      const file = join(project, 'model.swerk');
      await save(file);
      const text = readFileSync(file, 'utf8');
      assert.deepEqual(JSON.parse(text).metadata.codeSource, ['src']);
      assert.ok(!text.includes(home), 'filen indeholder en absolut sti');
    });

    it('opdaterer efter en genstart uden at spørge', async () => {
      writeFileSync(join(source, 'Shop.cs'), code('public string Name {get;set;}'));
      await restart();
      await open(join(project, 'model.swerk'));
      await nodeShows('Id');
      const windows = x11.windows(pid).length;
      await importMenu('Update from code');
      await shows(`The code is read from ${source}`);
      assert.equal(x11.windows(pid).length, windows, 'der blev åbnet en filvælger');
      await update();
      await nodeShows('Name');
    });

    it('spørger og viser den gamle sti, når mappen er flyttet', async () => {
      renameSync(source, moved);
      writeFileSync(join(moved, 'Shop.cs'), code('public int Points {get;set;}'));
      await importMenu('Update from code');
      await shows(`could not be read from ${source}`);
      await pick('[role=dialog] button', 'Choose folder', moved, 'dir');
      await update();
      await nodeShows('Points');
      // Filen har allerede en sti, så Gem skriver uden dialog. Den nye mappe ligger uden for
      // filens træ, så den relative sti fjernes.
      await click('button[aria-label="Save"]');
      await waitFor('filen uden kildesti', () => {
        const text = readFileSync(join(project, 'model.swerk'), 'utf8');
        return text.includes('Points') && JSON.parse(text).metadata.codeSource === undefined;
      });
    });

    it('siger til om lige linjer i et stort diagram, og valget huskes', async () => {
      await importMenu('PlantUML (class)');
      await session.execute(
        `const area = document.querySelector('[role=dialog] textarea');
         const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
         set.call(area, arguments[0]);
         area.dispatchEvent(new Event('input', { bubbles: true }));
         return true;`,
        [MANY],
      );
      await click('[role=dialog] button', 'Import');
      await shows('more than 150 elements');
      await click('.dmx-line-notice button', 'Use right angles');
      await shows('Lines');
      const file = join(project, 'stor.swerk');
      await save(file);
      assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).styles['@document'], {
        routing: 'orthogonal',
      });

      await restart();
      await open(file);
      await nodeShows('C150');
      await session.find('button', 'LinesRight angles');
      assert.ok(!(await pageText()).includes('more than 150 elements'));
    });
  },
);
