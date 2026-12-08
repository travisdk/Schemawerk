// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Henter eksempelprojekter til integrationstests i `.samples/` (ignoreret af git), fastlåst til en commit.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const SAMPLES = [
  {
    name: 'eShop',
    url: 'https://github.com/dotnet/eShop.git',
    commit: 'f75cb1d7f56b6a65dbe0eb578a3e8317a542d6bd',
  },
];

const root = join(import.meta.dirname, '..', '.samples');
const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

mkdirSync(root, { recursive: true });
for (const s of SAMPLES) {
  const dir = join(root, s.name);
  if (!existsSync(join(dir, '.git'))) {
    mkdirSync(dir, { recursive: true });
    git(dir, 'init', '-q');
    git(dir, 'remote', 'add', 'origin', s.url);
  }
  git(dir, 'fetch', '-q', '--depth=1', 'origin', s.commit);
  git(dir, 'checkout', '-q', '--detach', s.commit);
  console.log(`${s.name} @ ${s.commit.slice(0, 10)}`);
}
