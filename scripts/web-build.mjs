// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Bygger webappen til e2e, men kun hvis noget den bygges af er ændret siden sidst. Bruges af
 * `pnpm check:commit`; `pnpm verify` bygger altid forfra.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, lines } from './git.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STAMP = join(ROOT, 'apps/web/dist/.build-inputs');
const INPUTS = [
  'apps/web',
  'packages',
  'package.json',
  'pnpm-lock.yaml',
  'tsconfig.base.json',
  'LICENSE',
  'THIRD_PARTY_LICENSES.txt',
  'scripts/legal-files.mjs',
  'scripts/build-demo.mjs',
];

function inputHash() {
  const hash = createHash('sha256');
  const args = ['ls-files', '--cached', '--others', '--exclude-standard', '--', ...INPUTS];
  for (const file of lines(git(args, ROOT)).sort()) {
    const path = join(ROOT, file);
    if (!existsSync(path)) continue;
    hash.update(`${file}\0`).update(readFileSync(path)).update('\0');
  }
  return hash.digest('hex');
}

const wanted = inputHash();
const built = existsSync(STAMP) && existsSync(join(ROOT, 'dist/demo/index.html'));
if (built && readFileSync(STAMP, 'utf8') === wanted) {
  console.log('Webbuild genbruges (intet af det den bygges af er ændret).');
} else {
  execFileSync('pnpm', ['build:web'], { cwd: ROOT, stdio: 'inherit' });
  execFileSync('pnpm', ['build:demo'], { cwd: ROOT, stdio: 'inherit' });
  writeFileSync(STAMP, wanted);
}
