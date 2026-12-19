// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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

const display = ':97';
const xvfb = spawn('Xvfb', [display, '-screen', '0', '1600x1000x24', '-nolisten', 'tcp'], {
  stdio: 'ignore',
});
await new Promise((resolve) => setTimeout(resolve, 800));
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
