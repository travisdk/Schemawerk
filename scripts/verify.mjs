#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// pnpm verify: den fulde kørsel (verify:steps). Er den grøn på et rent arbejdstræ, noteres
// commit'en, så den må merges til main.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, isClean } from './git.mjs';
import { missingTools } from './tools.mjs';
import { markVerified } from './verified.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const head = () => git(['rev-parse', 'HEAD'], ROOT);

/** Hvorfor kørslen ikke kan noteres; null når den kan. */
function noStamp(before, missing) {
  if (!before.clean) return 'arbejdstræet havde ikke-committede ændringer, da kørslen startede';
  if (head() !== before.commit || !isClean(ROOT)) return 'indholdet blev ændret under kørslen';
  if (missing.length > 0) return 'tests blev sprunget over (manglende værktøjer)';
  return null;
}

const before = { commit: head(), clean: isClean(ROOT) };
const missing = missingTools();
for (const message of missing) console.warn(`ADVARSEL: ${message}`);
const started = Date.now();
const { status } = spawnSync('pnpm', ['run', 'verify:steps'], { cwd: ROOT, stdio: 'inherit' });
if (status !== 0) process.exit(status ?? 1);
const seconds = Math.round((Date.now() - started) / 1000);
const reason = noStamp(before, missing);
if (reason) {
  console.log(`\nverify er grøn (${seconds} s), men commit'en er IKKE noteret: ${reason}.`);
  console.log('Den kan derfor ikke merges til main.');
} else {
  markVerified(before.commit, ROOT);
  console.log(`\nverify er grøn (${seconds} s) for ${before.commit}; den må merges til main.`);
}
