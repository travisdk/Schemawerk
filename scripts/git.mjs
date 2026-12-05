// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Små git-hjælpere til check-, verify- og merge-scripterne. */
import { execFileSync } from 'node:child_process';

export const git = (args, cwd = process.cwd()) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

export const lines = (text) => text.split('\n').filter(Boolean);

export const isClean = (cwd) => git(['status', '--porcelain'], cwd) === '';

/**
 * Filer der er ændret i forhold til hvor grenen forlod `base`: commits, det staged og ustaged,
 * og nye filer. Slettede og omdøbte filer er med under deres gamle sti.
 */
export function changedFiles(base, cwd) {
  const from = git(['merge-base', 'HEAD', base], cwd);
  const tracked = lines(git(['diff', '--name-only', '--no-renames', from], cwd));
  const untracked = lines(git(['ls-files', '--others', '--exclude-standard'], cwd));
  return [...new Set([...tracked, ...untracked])].sort();
}
