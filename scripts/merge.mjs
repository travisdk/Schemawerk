#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// pnpm merge <gren> [besked]: merger en verificeret gren til main. Alle betingelser tjekkes, før
// noget røres.

import { spawnSync } from 'node:child_process';
import { git, isClean } from './git.mjs';
import { verifiedCommits } from './verified.mjs';

const [branch, message] = process.argv.slice(2);

function stop(reason) {
  console.error(`Ikke merget: ${reason}`);
  process.exit(1);
}

if (!branch) stop('brug: pnpm merge <gren> [besked]');
if (git(['symbolic-ref', '--short', 'HEAD']) !== 'main') stop('skift til main først.');
if (!isClean()) stop('arbejdstræet er ikke rent.');
const tip = git(['rev-parse', '--verify', `${branch}^{commit}`]);
if (!verifiedCommits().includes(tip))
  stop(`${branch} (${tip.slice(0, 8)}) har ingen grøn pnpm verify. Kør den på grenen.`);
if (spawnSync('git', ['merge-base', '--is-ancestor', 'main', tip]).status !== 0)
  stop(`main er kommet videre. Merge main ind i ${branch}, og kør pnpm verify igen.`);

const args = ['merge', '--no-ff', branch, '-m', message ?? `Merge branch '${branch}'`];
process.exit(spawnSync('git', args, { stdio: 'inherit' }).status ?? 1);
