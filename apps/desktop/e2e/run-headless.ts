// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { spawn, spawnSync } from 'node:child_process';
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
const result = spawnSync(process.execPath, ['--test', join(here, 'desktop.test.ts')], {
  stdio: 'inherit',
  env: { ...process.env, DISPLAY: display, WAYLAND_DISPLAY: '', DIAGRAMMIX_HEADLESS: '1' },
});
xvfb.kill();
process.exit(result.status ?? 1);
