#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// pnpm fetch:release: henter pakkerne fra den seneste grønne kørsel af build-workflowen på main
// ned i dist/release med gh. De gamle filer erstattes kun, når SHA256SUMS passer.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSums } from './checksums.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(DIST, 'release');
const ARTIFACT = 'schemawerk-packages';

const gh = (args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8' });

const filter = ['--workflow', 'build.yml', '--branch', 'main', '--status', 'success'];
const [run] = JSON.parse(
  gh(['run', 'list', ...filter, '--limit', '1', '--json', 'databaseId,headSha,url']),
);
if (!run)
  throw new Error('Ingen grøn kørsel af build.yml på main. Start en: gh workflow run build.yml');

mkdirSync(DIST, { recursive: true });
const staging = mkdtempSync(join(DIST, 'fetch-'));
try {
  gh(['run', 'download', String(run.databaseId), '--name', ARTIFACT, '--dir', staging]);
  checkSums(staging);
  rmSync(OUT, { recursive: true, force: true });
  renameSync(staging, OUT);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
console.log(`Pakkerne fra ${run.headSha.slice(0, 8)} ligger i ${OUT}\n${run.url}`);
