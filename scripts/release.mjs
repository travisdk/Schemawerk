#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// pnpm release: desktop-appens installationspakker og kommandolinjen som én arkivfil, samlet i
// dist/release med kontrolsummer. Linux giver deb, rpm og tar.gz; Windows NSIS-installer og zip.

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeSums } from './checksums.mjs';
import { pnpm } from './pnpm.mjs';
import { findSourceMaps } from './sourcemaps.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist/release');
const TAURI = join(ROOT, 'apps/desktop/src-tauri');
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const WINDOWS = process.platform === 'win32';
/** Debian sorterer 1.0.0~beta.1 før 1.0.0 og 1.0.0-beta.1 efter; Tauri skriver bindestregen. */
const DEB_VERSION = version.replace('-', '~');
/** Pakkeformaterne og enden på det filnavn, Tauri giver hver af dem. */
const BUNDLES = WINDOWS
  ? [['nsis', `_${version}_x64-setup.exe`]]
  : [
      ['deb', `_${version}_amd64.deb`],
      ['rpm', `-${version}-1.x86_64.rpm`],
    ];

/** Uden omskrivning havner byggemaskinens stier (og brugernavn) i binærfilens fejlbeskeder. */
const remap = [
  [homedir(), '/build'],
  [process.env.CARGO_HOME ?? join(homedir(), '.cargo'), '/cargo'],
  [ROOT, '/schemawerk'],
].map(([from, to]) => `--remap-path-prefix=${from}=${to}`);

const run = (command, args) => execFileSync(command, args, { cwd: ROOT, stdio: 'inherit' });

function desktop() {
  const kinds = BUNDLES.map(([kind]) => kind).join(',');
  pnpm(['--filter', '@schemawerk/desktop', 'exec', 'tauri', 'build', '--bundles', kinds], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: remap.join('\x1f') },
  });
  const exe = `schemawerk-desktop${WINDOWS ? '.exe' : ''}`;
  const binary = readFileSync(join(TAURI, 'target/release', exe));
  if (binary.includes(homedir())) throw new Error(`Binærfilen indeholder ${homedir()}`);
  for (const [kind, end] of BUNDLES) {
    const dir = join(TAURI, 'target/release/bundle', kind);
    const name = readdirSync(dir).find((file) => file.endsWith(end));
    if (!name) throw new Error(`Ingen ${kind}-pakke for version ${version}`);
    cpSync(join(dir, name), join(OUT, name));
    if (kind === 'deb') setDebVersion(join(OUT, name));
  }
}

/** Skriver deb-versionen med tilde, så den sorteres før udgivelsen; pakkens øvrige indhold er uændret. */
function setDebVersion(file) {
  const dir = mkdtempSync(join(tmpdir(), 'schemawerk-deb-'));
  try {
    run('dpkg-deb', ['-R', file, dir]);
    const control = join(dir, 'DEBIAN/control');
    writeFileSync(
      control,
      readFileSync(control, 'utf8').replace(/^Version: .*$/m, `Version: ${DEB_VERSION}`),
    );
    run('dpkg-deb', ['--build', '--root-owner-group', dir, file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const shown = execFileSync('dpkg-deb', ['-f', file, 'Version'], { encoding: 'utf8' }).trim();
  if (shown !== DEB_VERSION) throw new Error(`deb-versionen er ${shown}, ikke ${DEB_VERSION}`);
}

/** tar.gz på Linux; zip på Windows med systemets tar (bsdtar vælger format efter endelsen). */
function archive(name) {
  if (!WINDOWS) return run('tar', ['-czf', join(OUT, `${name}.tar.gz`), '-C', OUT, name]);
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/tar.exe');
  run(tar, ['-a', '-cf', join(OUT, `${name}.zip`), '-C', OUT, name]);
}

function cli() {
  pnpm(['build:cli'], { cwd: ROOT, stdio: 'inherit' });
  const name = `schemawerk-cli-${version}`;
  const staging = join(OUT, name);
  cpSync(join(ROOT, 'apps/cli/dist'), staging, { recursive: true });
  cpSync(join(ROOT, 'LICENSE'), join(staging, 'LICENSE'));
  cpSync(join(ROOT, 'THIRD_PARTY_LICENSES.txt'), join(staging, 'THIRD_PARTY_LICENSES.txt'));
  cpSync(join(ROOT, 'docs/cli-package.md'), join(staging, 'README.md'));
  const maps = findSourceMaps(staging);
  if (maps.length > 0) throw new Error(`Source maps i kommandolinjen:\n${maps.join('\n')}`);
  archive(name);
  rmSync(staging, { recursive: true });
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
desktop();
cli();
writeSums(OUT);
console.log(`\nPakkerne ligger i ${OUT}`);
