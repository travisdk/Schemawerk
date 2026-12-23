// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

/**
 * Kører desktop-testene på en virtuel skærm (Xvfb), så der aldrig åbnes
 * vinduer på brugerens skærm. Uden Xvfb springes testene over.
 */
const here = dirname(fileURLToPath(import.meta.url));
const hasXvfb = spawnSync('which', ['Xvfb'], { stdio: 'ignore' }).status === 0;
if (!hasXvfb) {
  console.log('Desktop-tests sprunget over: Xvfb mangler (sudo apt install xvfb).');
  process.exit(0);
}

/**
 * Xvfb vælger selv et ledigt skærmnummer og skriver det på fil-descriptor 3, når den er klar til
 * forbindelser. Så starter testene aldrig uden skærm, heller ikke lige efter en anden kørsel.
 */
function startXvfb() {
  const server = spawn(
    'Xvfb',
    ['-displayfd', '3', '-screen', '0', '1600x1000x24', '-nolisten', 'tcp'],
    {
      stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
    },
  );
  const ready = new Promise<string>((resolve, reject) => {
    let text = '';
    (server.stdio[3] as Readable).on('data', (chunk: Buffer) => {
      text += chunk.toString();
      if (text.includes('\n')) resolve(`:${text.trim()}`);
    });
    server.on('exit', (code) => reject(new Error(`Xvfb stoppede før start (kode ${code})`)));
  });
  return { server, ready };
}

const { server: xvfb, ready } = startXvfb();
const display = await ready;
// Appens egne mapper, så testene aldrig rører brugerens indstillinger, og så GTK's
// "Print to File" havner her. CUPS peges ud i intet, så ingen rigtig printer kan vælges.
const home = mkdtempSync(join(tmpdir(), 'schemawerk-desktop-'));
const prints = join(home, 'documents');
for (const name of ['config', 'data', 'documents']) mkdirSync(join(home, name));
writeFileSync(join(home, 'config', 'user-dirs.dirs'), `XDG_DOCUMENTS_DIR="${prints}"\n`);

// Xvfb har ingen grafikkort. NVIDIA's EGL får WebKit til at gå ned, når appen lukkes, og de store
// core dumps gør de næste tests langsomme; Mesas softwaregrafik bruges i stedet, hvor den findes.
const MESA = '/usr/share/glvnd/egl_vendor.d/50_mesa.json';
const graphics: Record<string, string> = existsSync(MESA)
  ? { __EGL_VENDOR_LIBRARY_FILENAMES: MESA, LIBGL_ALWAYS_SOFTWARE: '1' }
  : {};

// Et argument vælger kun de filer, hvis navn indeholder det (fx `connect-drag`).
const only = process.argv[2] ?? '';
const files = ['desktop.test.ts', 'pdf.test.ts', 'source.test.ts', 'connect-drag.test.ts']
  .filter((name) => name.includes(only))
  .map((name) => join(here, name));
// Én fil ad gangen: de deler driverens port og skærmen.
const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], {
  stdio: 'inherit',
  // Fast engelsk sprog: appen følger systemsproget, og testene leder efter engelske tekster.
  env: {
    ...process.env,
    ...graphics,
    DISPLAY: display,
    WAYLAND_DISPLAY: '',
    SCHEMAWERK_HEADLESS: '1',
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
    LANGUAGE: 'en_US',
    XDG_CONFIG_HOME: join(home, 'config'),
    XDG_DATA_HOME: join(home, 'data'),
    CUPS_SERVER: '/nonexistent/cups.sock',
    SCHEMAWERK_PRINT_DIR: prints,
  },
});
xvfb.kill();
rmSync(home, { recursive: true, force: true });
process.exit(result.status ?? 1);
