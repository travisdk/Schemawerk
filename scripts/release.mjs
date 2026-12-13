#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// pnpm release: deb- og rpm-pakker af desktop-appen og kommandolinjen som én arkivfil,
// samlet i dist/release med kontrolsummer. Kører på Linux.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSourceMaps } from './sourcemaps.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist/release');
const TAURI = join(ROOT, 'apps/desktop/src-tauri');
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

/** Uden omskrivning havner byggemaskinens stier (og brugernavn) i binærfilens fejlbeskeder. */
const remap = [
  [homedir(), '/build'],
  [process.env.CARGO_HOME ?? join(homedir(), '.cargo'), '/cargo'],
  [ROOT, '/schemawerk'],
].map(([from, to]) => `--remap-path-prefix=${from}=${to}`);

const run = (command, args, env = {}) =>
  execFileSync(command, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });

function desktop() {
  run(
    'pnpm',
    ['--filter', '@schemawerk/desktop', 'exec', 'tauri', 'build', '--bundles', 'deb,rpm'],
    {
      CARGO_ENCODED_RUSTFLAGS: remap.join('\x1f'),
    },
  );
  const binary = readFileSync(join(TAURI, 'target/release/schemawerk-desktop'));
  if (binary.includes(homedir())) throw new Error(`Binærfilen indeholder ${homedir()}`);
  for (const [kind, end] of [
    ['deb', `_${version}_amd64.deb`],
    ['rpm', `-${version}-1.x86_64.rpm`],
  ]) {
    const dir = join(TAURI, 'target/release/bundle', kind);
    const name = readdirSync(dir).find((file) => file.endsWith(end));
    if (!name) throw new Error(`Ingen ${kind}-pakke for version ${version}`);
    cpSync(join(dir, name), join(OUT, name));
  }
}

function cli() {
  run('pnpm', ['build:cli']);
  const name = `schemawerk-cli-${version}`;
  const staging = join(OUT, name);
  cpSync(join(ROOT, 'apps/cli/dist'), staging, { recursive: true });
  cpSync(join(ROOT, 'LICENSE'), join(staging, 'LICENSE'));
  cpSync(join(ROOT, 'THIRD_PARTY_LICENSES.txt'), join(staging, 'THIRD_PARTY_LICENSES.txt'));
  cpSync(join(ROOT, 'docs/cli-package.md'), join(staging, 'README.md'));
  const maps = findSourceMaps(staging);
  if (maps.length > 0) throw new Error(`Source maps i kommandolinjen:\n${maps.join('\n')}`);
  run('tar', ['-czf', join(OUT, `${name}.tar.gz`), '-C', OUT, name]);
  rmSync(staging, { recursive: true });
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
desktop();
cli();
const sums = readdirSync(OUT)
  .sort()
  .map(
    (file) =>
      `${createHash('sha256')
        .update(readFileSync(join(OUT, file)))
        .digest('hex')}  ${file}\n`,
  );
writeFileSync(join(OUT, 'SHA256SUMS'), sums.join(''));
console.log(`\nPakkerne ligger i ${OUT}`);
