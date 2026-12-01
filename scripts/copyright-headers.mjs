#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Sikrer at alle kildefiler (ts, tsx, mts, mjs, css, rs) i packages, apps og
// scripts starter med copyright-linjen.
//
//   node scripts/copyright-headers.mjs --check   fejler hvis en fil mangler den
//   node scripts/copyright-headers.mjs --fix     tilføjer den

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOTICE = 'Copyright (c) 2026 Henrik Juhl. All rights reserved.';
const EXTENSIONS = /\.(ts|tsx|mts|mjs|css|rs)$/;

// Versionsstyrede kildefiler (genererede filer og node_modules er ikke i git).
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  cwd: ROOT,
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => /^(packages|apps|scripts)\//.test(f) && EXTENSIONS.test(f))
  // gen: genererede filer. fixtures: kildekode skrevet som testdata til kodeimporten.
  .filter((f) => !f.includes('/gen/') && !f.includes('/fixtures/'));

const header = (file) => (file.endsWith('.css') ? `/* ${NOTICE} */` : `// ${NOTICE}`);

const fix = process.argv.includes('--fix');
const missing = [];
for (const file of files) {
  const path = join(ROOT, file);
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    continue; // slettet i arbejdstræet
  }
  const head = text.split('\n').slice(0, 3).join('\n');
  if (head.includes(NOTICE)) continue;
  missing.push(file);
  if (fix) {
    // Shebang skal blive stående øverst.
    const shebang = text.startsWith('#!') ? text.slice(0, text.indexOf('\n') + 1) : '';
    writeFileSync(path, `${shebang}${header(file)}\n${text.slice(shebang.length)}`);
  }
}

if (fix) {
  console.log(`Copyright-linje tilføjet i ${missing.length} filer.`);
} else if (missing.length > 0) {
  console.error(
    `Copyright-linjen mangler i ${missing.length} filer (kør: pnpm headers:fix):\n` +
      missing.map((f) => `  - ${f}`).join('\n'),
  );
  process.exit(1);
} else {
  console.log(`Copyright-linjer OK i ${files.length} kildefiler.`);
}
