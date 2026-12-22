#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
//   pnpm check          afhængighedstjek (docs/arkitektur.md), typecheck, lint, formatering og unit-tests for det ændrede
//   pnpm check:commit   desuden størrelse, licenser, copyright og relevante e2e-tests i Chromium
//
//   --base <ref>   sammenlign med en anden gren end main
//   --dry-run      vis kun hvad der ville blive kørt

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { perfFiles, readWorkspace, selectPackages, selectSpecs } from './affected.mjs';
import { changedFiles } from './git.mjs';
import { missingTools } from './tools.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LINTABLE = /\.(ts|tsx|mts|js|mjs)$/;
const LINT_CONFIG = /^(eslint\.config\.js|pnpm-lock\.yaml|\.prettierrc\.json|\.prettierignore)$/;

/** Trinene som [navn, kommando, argumenter]. */
function fileSteps(files, selected, workspace) {
  const present = files.filter((f) => existsSync(join(ROOT, f)));
  const everything = files.some((f) => LINT_CONFIG.test(f));
  const lintable = present.filter((f) => LINTABLE.test(f));
  const filters = selected.packages.flatMap((d) => ['--filter', workspace.get(d).name]);
  const typecheck = selected.all
    ? ['typecheck']
    : [...filters, '--workspace-concurrency=4', 'run', 'typecheck'];
  // Altid: en ny afhængighed i én pakke vælger ellers ikke testen i scripts/.
  const steps = [['architecture', 'node', ['scripts/architecture.mjs']]];
  if (selected.packages.length > 0) steps.push(['typecheck', 'pnpm', typecheck]);
  if (everything) steps.push(['lint', 'pnpm', ['lint']], ['format', 'pnpm', ['format:check']]);
  else {
    // --no-warn-ignored: ændrede filer, som ESLint er sat til at springe over, er ikke en fejl.
    if (lintable.length > 0)
      steps.push(['lint', 'pnpm', ['exec', 'eslint', '--no-warn-ignored', ...lintable]]);
    if (present.length > 0)
      steps.push([
        'format',
        'pnpm',
        ['exec', 'prettier', '--check', '--ignore-unknown', ...present],
      ]);
  }
  return steps;
}

function unitStep(selected) {
  // bench har kun ydelsestests, som hører til pnpm verify og pnpm bench.
  // Fulde stier: et relativt filter kan tavst ramme ingenting.
  const dirs = selected.packages.filter((d) => d !== 'bench').map((d) => `${join(ROOT, d)}/`);
  if (!selected.all && dirs.length === 0) return [];
  const args = ['exec', 'vitest', 'run'];
  return [['unit', 'pnpm', selected.all ? args : [...args, ...dirs]]];
}

function commitSteps(files, specs) {
  const steps = [
    ['size', 'pnpm', ['size:check']],
    ['licenses', 'pnpm', ['licenses:check']],
    ['headers', 'pnpm', ['headers:check']],
  ];
  if (specs.specs.length === 0) return steps;
  const run = ['--filter', '@schemawerk/web', 'exec', 'playwright', 'test', '--project=chromium'];
  const only = specs.all ? [] : specs.specs.map((s) => `e2e/${s}`);
  return [
    ...steps,
    ['web-build', 'node', ['scripts/web-build.mjs']],
    ['e2e', 'pnpm', [...run, ...only]],
  ];
}

function describeSelection(files, selected, specs, commit) {
  console.log(`Ændrede filer: ${files.length}`);
  console.log(
    selected.all
      ? `Pakker: alle (fælles fil ændret: ${selected.reason})`
      : `Pakker: ${selected.packages.join(', ') || 'ingen'}`,
  );
  if (!commit) return;
  if (specs.all) console.log(`E2e (Chromium): alle (pga. ${specs.reason})`);
  else
    console.log(
      `E2e (Chromium): ${specs.specs.join(', ') || 'ingen'}` +
        (specs.areas.length > 0 ? ` [områder: ${specs.areas.join(', ')}]` : ''),
    );
}

function runSteps(steps) {
  const times = [];
  for (const [name, command, args] of steps) {
    console.log(`\n── ${name}`);
    const started = Date.now();
    const { status } = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' });
    times.push(`${name} ${((Date.now() - started) / 1000).toFixed(1)} s`);
    if (status !== 0) {
      console.error(`\nFEJL i trinnet "${name}".`);
      process.exit(status ?? 1);
    }
  }
  console.log(`\nGrønt: ${times.join(', ')}`);
}

const { values } = parseArgs({
  options: {
    commit: { type: 'boolean', default: false },
    base: { type: 'string', default: 'main' },
    'dry-run': { type: 'boolean', default: false },
  },
});
const files = changedFiles(values.base, ROOT);
if (files.length === 0) {
  console.log(`Ingen ændringer i forhold til ${values.base}.`);
  process.exit(0);
}
const workspace = readWorkspace(ROOT);
const selected = selectPackages(files, workspace);
const specs = selectSpecs(files, workspace);
for (const message of missingTools()) console.warn(`ADVARSEL: ${message}`);
describeSelection(files, selected, specs, values.commit);
const perf = perfFiles(files);
if (perf.length > 0)
  console.log(`Ydelsesrelevante filer ændret (${perf.join(', ')}): kør også pnpm bench.`);
const steps = [
  ...fileSteps(files, selected, workspace),
  ...unitStep(selected),
  ...(values.commit ? commitSteps(files, specs) : []),
];
if (values['dry-run']) console.log(`Trin: ${steps.map(([name]) => name).join(', ')}`);
else runSteps(steps);
