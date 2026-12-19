// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import assert from 'node:assert/strict';
import type { ChildProcess } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { missingTools, Session, startDriver, waitFor, x11 } from './driver.ts';

/**
 * Et linjetræk i den rigtige desktop-app (WebKitGTK): WebKit markerede før alt fra prikken til musen, og det
 * tegnede et stort trappeformet farvet område i lærredet. Musen styres med xdotool, og skærmen aflæses.
 */
const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, '../src-tauri/target/debug/schemawerk-desktop');
const PORT = 4446;
const missing = missingTools(APP);

type Rect = { x: number; y: number; w: number; h: number };

describe(
  'linjetræk i desktop-appen',
  { skip: missing.length ? `mangler ${missing.join(', ')}` : false },
  () => {
    let driver: ChildProcess | undefined;
    let session: Session;
    const shots = mkdtempSync(join(tmpdir(), 'schemawerk-drag-'));

    const rect = (css: string, text?: string) =>
      session.execute<Rect>(
        `const [css, text] = arguments;
       const el = [...document.querySelectorAll(css)].find((e) => text === null || e.textContent.trim().startsWith(text));
       const r = el.getBoundingClientRect();
       return { x: r.x, y: r.y, w: r.width, h: r.height };`,
        [css, text ?? null],
      );
    const mid = (r: Rect): [number, number] => [
      Math.round(r.x + r.w / 2),
      Math.round(r.y + r.h / 2),
    ];
    const move = (x: number, y: number) =>
      x11.run('mousemove', String(Math.round(x)), String(Math.round(y)));
    /** Den hyppigste farve i et felt af skærmen (gitterprikkerne er sjældne, så det er lærredets egen farve). */
    const dominant = (x: number, y: number) => {
      const file = join(shots, 'screen.png');
      execFileSync('import', ['-window', 'root', file]);
      const histogram = execFileSync(
        'convert',
        [file, '-crop', `160x160+${x}+${y}`, '-format', '%c', 'histogram:info:-'],
        { encoding: 'utf8' },
      );
      const top = histogram
        .split('\n')
        .map((line) => ({
          count: Number(line.match(/(\d+):/)?.[1] ?? 0),
          color: line.match(/#[0-9A-F]{6}/)?.[0],
        }))
        .sort((a, b) => b.count - a.count)[0];
      return top?.color;
    };

    before(async () => {
      driver = await startDriver(PORT);
      session = await Session.create(`http://127.0.0.1:${PORT}`, APP);
      await waitFor('editor-API', () =>
        session.execute<boolean>('return Boolean(window.schemawerk)'),
      );
      const pid = Number(execFileSync('pgrep', ['-n', '-f', APP], { encoding: 'utf8' }).trim());
      const win = await waitFor('hovedvindue', () => x11.windows(pid)[0]);
      x11.run('windowsize', win, '1920', '1080');
      x11.run('windowmove', win, '0', '0');
    });

    after(async () => {
      await session?.close().catch(() => undefined);
      driver?.kill();
      rmSync(shots, { recursive: true, force: true });
    });

    it('en strøm trukket ud af banen markerer ingenting og farver ikke lærredet', async () => {
      await session.click(await session.find('.dmx-welcome-card', 'UML activity diagram'));
      await session.find('.react-flow');
      await session.click(await session.find('button', 'New lane'));
      await waitFor('bane', () =>
        session.execute<boolean>(
          'return Boolean(document.querySelector(\'[data-node-type="uml.lane"]\'))',
        ),
      );
      const [ax, ay] = mid(await rect('[data-testid="diagram-node"]', 'Action'));
      const [lx, ly] = mid(await rect('[data-node-type="uml.lane"]'));
      move(ax, ay);
      x11.run('mousedown', '1');
      for (let i = 1; i <= 10; i++) move(ax + ((lx - ax) * i) / 10, ay + ((ly - ay) * i) / 10);
      x11.run('mouseup', '1');
      await waitFor('Action i banen', async () => {
        const [, y] = mid(await rect('[data-testid="diagram-node"]', 'Action'));
        return Math.abs(y - ly) < 80;
      });

      const [dx, dy] = mid(
        await rect('[data-testid="diagram-node"][data-node-text="Action"] .dmx-connector-bottom'),
      );
      move(ax, ay);
      move(dx, dy);
      x11.run('mousedown', '1');
      for (let i = 1; i <= 12; i++) move(dx + (16 * i) / 12, dy + (130 * i) / 12);
      await waitFor('linjen vises', () =>
        session.execute<boolean>(
          "return Boolean(document.querySelector('.react-flow__connection-path'))",
        ),
      );
      try {
        const collapsed = await session.execute<boolean>(
          'const s = window.getSelection(); return !s || s.isCollapsed;',
        );
        assert.equal(collapsed, true, 'intet må være markeret under trækket');
        // Skærmen: der hvor det farvede område sad (til højre for banen og nedad), står lærredets egen farve.
        const background = await session.execute<string>(
          `const c = getComputedStyle(document.querySelector('.react-flow')).backgroundColor.match(/\\d+/g).map(Number);
         return '#' + c.slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();`,
        );
        assert.equal(dominant(1500, 800), background, 'lærredet er uden farvet område til højre');
        assert.equal(dominant(1300, 950), background, 'lærredet er uden farvet område nederst');
      } finally {
        x11.run('mouseup', '1');
      }
    });
  },
);
