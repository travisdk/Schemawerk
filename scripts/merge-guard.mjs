#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Kaldes af git-hooks pre-merge-commit og pre-commit. Stopper et merge til main, hvis resultatet
// ikke er præcis det indhold, en grøn pnpm verify har kørt på. Alt andet slipper igennem.

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { git } from './git.mjs';
import { isVerifiedTree } from './verified.mjs';

const hook = process.argv[2];

function onMain() {
  try {
    return git(['symbolic-ref', '--short', 'HEAD']) === 'main';
  } catch {
    return false;
  }
}

/** pre-commit bruges også ved almindelige commits; kun et merge med konflikter skal tjekkes dér. */
const finishingMerge = () =>
  existsSync(join(resolve(git(['rev-parse', '--git-dir'])), 'MERGE_HEAD'));

if (onMain() && (hook === 'pre-merge-commit' || finishingMerge())) {
  if (!isVerifiedTree(git(['write-tree']))) {
    console.error(
      [
        'Merge til main er stoppet: indholdet har ingen grøn pnpm verify.',
        'Afbryd med "git merge --abort". Kør derefter på grenen:',
        '  git merge main     (hvis main er kommet videre)',
        '  pnpm verify        (med alt committet)',
        'og på main: pnpm merge <gren>',
      ].join('\n'),
    );
    process.exit(1);
  }
}
