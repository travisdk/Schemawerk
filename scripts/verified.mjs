// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Hvilke commits der har en grøn `pnpm verify`: én hash pr. linje i .git/schemawerk-verified.
 * Filen er lokal og kommer aldrig med i git.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { git, lines } from './git.mjs';

export const stampFile = (cwd = process.cwd()) =>
  join(resolve(cwd, git(['rev-parse', '--git-common-dir'], cwd)), 'schemawerk-verified');

export function verifiedCommits(cwd) {
  const file = stampFile(cwd);
  return existsSync(file) ? lines(readFileSync(file, 'utf8')) : [];
}

export function markVerified(commit, cwd) {
  if (!verifiedCommits(cwd).includes(commit)) appendFileSync(stampFile(cwd), `${commit}\n`);
}

/** Har en verificeret commit præcis dette indhold? */
export function isVerifiedTree(tree, cwd) {
  return verifiedCommits(cwd).some((commit) => {
    try {
      return git(['rev-parse', `${commit}^{tree}`], cwd) === tree;
    } catch {
      return false; // commit'en findes ikke længere
    }
  });
}
