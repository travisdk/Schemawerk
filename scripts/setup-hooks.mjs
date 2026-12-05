#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Køres af "pnpm install" (prepare): slår merge-sikringen til i dette klon.

import { git } from './git.mjs';

try {
  git(['config', 'core.hooksPath', 'scripts/git-hooks']);
  // Uden --no-ff ville et fast-forward flytte main uden at nogen hook blev kaldt.
  git(['config', 'branch.main.mergeoptions', '--no-ff']);
} catch {
  console.warn('Ikke et git-klon: merge-sikringen er ikke slået til.');
}
