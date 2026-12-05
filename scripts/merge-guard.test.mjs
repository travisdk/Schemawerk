// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from './git.mjs';
import { markVerified } from './verified.mjs';

const SCRIPTS = dirname(fileURLToPath(import.meta.url));
let repo;

const run = (command, ...args) => spawnSync(command, args, { cwd: repo, encoding: 'utf8' });
const merge = (...args) => run('node', 'scripts/merge.mjs', ...args);
const head = () => git(['rev-parse', 'HEAD'], repo);

function commit(file, text) {
  writeFileSync(join(repo, file), text);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', file], repo);
  return head();
}

/** Et lille klon med scripterne, en main og en gren med én commit. */
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'merge-guard-'));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'Test'], repo);
  mkdirSync(join(repo, 'scripts'));
  for (const name of ['git.mjs', 'verified.mjs', 'merge.mjs', 'merge-guard.mjs', 'git-hooks'])
    cpSync(join(SCRIPTS, name), join(repo, 'scripts', name), { recursive: true });
  cpSync(join(SCRIPTS, 'setup-hooks.mjs'), join(repo, 'scripts', 'setup-hooks.mjs'));
  commit('a.txt', 'a');
  run('node', 'scripts/setup-hooks.mjs');
  git(['switch', '-q', '-c', 'gren'], repo);
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

const onBranch = () => {
  const tip = commit('b.txt', 'b');
  git(['switch', '-q', 'main'], repo);
  return tip;
};

describe('merge-sikringen', () => {
  it('afviser en gren uden grøn verify, både via scriptet og direkte med git', () => {
    onBranch();
    const before = head();
    expect(merge('gren').stderr).toContain('har ingen grøn pnpm verify');
    const direct = run('git', 'merge', 'gren');
    expect(direct.status).not.toBe(0);
    expect(direct.stderr).toContain('Merge til main er stoppet');
    expect(head()).toBe(before);
  });

  it('merger en verificeret gren', () => {
    markVerified(onBranch(), repo);
    expect(merge('gren').status).toBe(0);
    expect(git(['log', '-1', '--format=%s'], repo)).toBe("Merge branch 'gren'");
  });

  it('afviser, når grenen har fået en commit efter verify', () => {
    markVerified(commit('b.txt', 'b'), repo);
    commit('c.txt', 'c');
    git(['switch', '-q', 'main'], repo);
    expect(merge('gren').status).toBe(1);
    expect(run('git', 'merge', 'gren').status).not.toBe(0);
  });

  it('afviser, når main er kommet videre, så resultatet ikke er det verificerede', () => {
    markVerified(onBranch(), repo);
    commit('d.txt', 'd');
    expect(merge('gren').stderr).toContain('main er kommet videre');
    expect(run('git', 'merge', 'gren').status).not.toBe(0);
  });

  it('blokerer ikke almindeligt arbejde: commits og merge mellem grene', () => {
    commit('b.txt', 'b');
    git(['switch', '-q', '-c', 'anden', 'main'], repo);
    commit('c.txt', 'c');
    expect(run('git', 'merge', 'gren', '-m', 'sammen').status).toBe(0);
    git(['switch', '-q', 'main'], repo);
    expect(commit('e.txt', 'e')).toBeTruthy();
  });
});
