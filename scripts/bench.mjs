// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * pnpm bench: ydelsesmålinger med syntetiske dokumenter. Node-delen (layout,
 * flytning, undo/redo) køres med vitest, browser-delen (ændring til færdig
 * rendering) med Playwright mod webappens produktionsbuild. Resultaterne
 * skrives som én tabel til konsollen og til bench/.results/results.md.
 *
 * `pnpm bench --node` springer browser-delen over.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'bench', '.results');
const nodeFile = join(out, 'node.json');
const browserFile = join(out, 'browser.json');
const nodeOnly = process.argv.includes('--node');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) {
    console.error(`Fejlede: ${command} ${args.join(' ')}`);
    process.exit(result.status ?? 1);
  }
}

run('pnpm', ['exec', 'vitest', 'run', '--config', 'bench/vitest.bench.config.ts'], {
  BENCH_OUT: nodeFile,
});
if (!nodeOnly) {
  run('pnpm', ['--filter', '@schemawerk/web', 'build']);
  run(
    'pnpm',
    [
      '--filter',
      '@schemawerk/web',
      'exec',
      'playwright',
      'test',
      '-c',
      'playwright.bench.config.ts',
    ],
    { BENCH_BROWSER_OUT: browserFile },
  );
}

const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []);
const results = [...read(nodeFile), ...read(browserFile)];

function format(ms) {
  if (!Number.isFinite(ms)) return '–';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  if (ms >= 100) return `${ms.toFixed(0)} ms`;
  return `${ms.toFixed(1)} ms`;
}

const table = [
  '| Gruppe | Måling | Median | Kørsler |',
  '| --- | --- | ---: | ---: |',
  ...results.map((r) => `| ${r.group} | ${r.name} | ${format(r.median)} | ${r.runs} |`),
].join('\n');
writeFileSync(join(out, 'results.md'), `${table}\n`);
console.log(`\n${table}\n`);
console.log(`Gemt i ${join('bench', '.results', 'results.md')}`);
