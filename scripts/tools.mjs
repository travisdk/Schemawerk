// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Eksterne værktøjer nogle tests kræver. Mangler de, springes testene over med denne besked. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const onPath = (command) => spawnSync('which', [command], { stdio: 'ignore' }).status === 0;

const REQUIRED = [
  {
    tools: ['pdftoppm', 'pdfinfo', 'pdftotext'],
    skips: 'de visuelle PDF-tests (web) og desktop-testene af PDF og udskrift',
    install: 'sudo apt install poppler-utils (macOS: brew install poppler)',
  },
  {
    tools: ['Xvfb', 'xdotool', 'WebKitWebDriver'],
    skips: 'desktop-testene',
    install: 'sudo apt install xvfb xdotool webkit2gtk-driver',
  },
  {
    tools: [join(homedir(), '.cargo/bin/tauri-driver')],
    skips: 'desktop-testene',
    install: 'cargo install tauri-driver',
  },
];

/** Én besked pr. manglende gruppe; tom liste når alt er på plads. */
export function missingTools(has = (t) => (t.startsWith('/') ? existsSync(t) : onPath(t))) {
  return REQUIRED.flatMap(({ tools, skips, install }) => {
    const missing = tools.filter((t) => !has(t));
    return missing.length === 0
      ? []
      : [`Mangler ${missing.join(', ')}: ${skips} springes over. Installér: ${install}`];
  });
}
