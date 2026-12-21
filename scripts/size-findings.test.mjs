// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from './git.mjs';
import { cssFindings, FILE_LIMIT } from './size-findings.mjs';

let repo;
const sheet = (lines) => '.a {}\n'.repeat(lines);
const write = (file, lines) => writeFileSync(join(repo, file), sheet(lines));
const found = () =>
  cssFindings(repo)
    .map((f) => f.path)
    .sort();

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'size-findings-'));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.com'], repo);
  git(['config', 'user.name', 'Test'], repo);
  write('grown.css', 1);
  write('removed.css', FILE_LIMIT + 1);
  writeFileSync(join(repo, '.gitignore'), 'ignored.css\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'start'], repo);
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe('størrelsestjekket ser arbejdstræet', () => {
  it('fanger nye, staged og ændrede filer før commit', () => {
    write('untracked.css', FILE_LIMIT + 1);
    write('staged.css', FILE_LIMIT + 1);
    git(['add', 'staged.css'], repo);
    write('grown.css', FILE_LIMIT + 1);
    rmSync(join(repo, 'removed.css'));
    expect(found()).toEqual(['grown.css', 'staged.css', 'untracked.css']);
  });

  it('springer ignorerede filer og filer på grænsen over', () => {
    rmSync(join(repo, 'removed.css'));
    write('ignored.css', FILE_LIMIT + 1);
    write('limit.css', FILE_LIMIT);
    expect(found()).toEqual([]);
  });
});
