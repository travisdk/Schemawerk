#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Fejler, hvis en pakke afhænger af noget, den ikke må ifølge docs/arkitektur.md: både i
// package.json og i kildefilernes imports (også relative stier ud af pakken).

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readWorkspace } from './affected.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Gruppen afgøres af mappen; de enkelte undtagelser står før deres gruppe. */
const GROUPS = [
  [/^packages\/core$/, 'core'],
  [/^packages\/editor$/, 'editor'],
  [/^packages\/diagrams\//, 'diagrams'],
  [/^packages\/shared\/diagram-common$/, 'diagramCommon'],
  [/^packages\/shared\//, 'shared'],
  [/^packages\/export\//, 'export'],
  [/^packages\/code-sync$/, 'codeSync'],
  [/^apps\//, 'apps'],
  [/^bench$/, 'bench'],
];

const SHARED = ['shared', 'diagramCommon'];
const PACKAGES = ['core', 'editor', 'diagrams', ...SHARED, 'export', 'codeSync'];

/** Tabellen i docs/arkitektur.md: gruppe → de grupper den må bruge. */
export const ALLOWED = {
  core: [],
  editor: ['core', 'shared'],
  diagrams: ['core', 'editor', ...SHARED],
  diagramCommon: ['core', 'editor', ...SHARED],
  shared: ['core', 'shared'],
  export: ['core', ...SHARED],
  codeSync: ['core', 'diagrams', ...SHARED],
  apps: [...PACKAGES, 'bench'],
  bench: PACKAGES,
};

/** Hvad tests desuden må bruge (devDependencies og testfiler). */
export const TEST_ONLY = { export: ['diagrams'] };

export const groupOf = (dir) => GROUPS.find(([pattern]) => pattern.test(dir))?.[1] ?? null;

/** Hvorfor `from` ikke må bruge `to`; null når den gerne må. */
export function forbidden(from, to, test) {
  if (from === to) return null;
  const group = groupOf(from);
  if (!group) return `${from} står ikke i docs/arkitektur.md`;
  const allowed = [...ALLOWED[group], ...(test ? (TEST_ONLY[group] ?? []) : [])];
  return allowed.includes(groupOf(to)) ? null : `${from} må ikke bruge ${to}`;
}

const SPECIFIER = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|@import\s+)['"]([^'"\n]+)['"]/g;
const TEST_FILE = /\.(test|spec)\.[a-z]+$|\/e2e\/|\/test-[^/]+$/;

/** Pakkemapperne en fil importerer fra. `dirs` er pakkenavn → mappe. */
export function importsOf(file, source, dirs) {
  const all = [...dirs.values()];
  return [...source.matchAll(SPECIFIER)].flatMap(([, spec]) => {
    if (spec.startsWith('.')) {
      const path = posix.join(posix.dirname(file), spec);
      return all.filter((dir) => path.startsWith(`${dir}/`));
    }
    const name = spec.split('/').slice(0, 2).join('/');
    return dirs.has(name) ? [dirs.get(name)] : [];
  });
}

function manifestProblems(root, dir, dirs) {
  const manifest = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
  const runtime = ['dependencies', 'peerDependencies', 'optionalDependencies'];
  return [...runtime, 'devDependencies'].flatMap((field) =>
    Object.keys(manifest[field] ?? {})
      .filter((name) => dirs.has(name))
      .map((name) => forbidden(dir, dirs.get(name), field === 'devDependencies'))
      .filter(Boolean)
      .map((reason) => `${dir}/package.json (${field}): ${reason}`),
  );
}

function sourceProblems(root, workspace, dirs) {
  const list = ['ls-files', '--cached', '--others', '--exclude-standard', '-z'];
  const files = execFileSync('git', list, { cwd: root, encoding: 'utf8' }).split('\0');
  return files.flatMap((file) => {
    if (!/\.(ts|tsx|mts|js|mjs|css)$/.test(file) || file.includes('/fixtures/')) return [];
    const own = [...workspace.keys()].find((dir) => file.startsWith(`${dir}/`));
    if (!own || !existsSync(join(root, file))) return [];
    return importsOf(file, readFileSync(join(root, file), 'utf8'), dirs)
      .map((to) => forbidden(own, to, TEST_FILE.test(file)))
      .filter(Boolean)
      .map((reason) => `${file}: ${reason}`);
  });
}

/** Alle brud i repoet. */
export function problems(root = ROOT) {
  const workspace = readWorkspace(root);
  const dirs = new Map([...workspace].map(([dir, { name }]) => [name, dir]));
  const unknown = [...workspace.keys()]
    .filter((dir) => !groupOf(dir))
    .map((dir) => `${dir} står ikke i docs/arkitektur.md`);
  return [
    ...unknown,
    ...[...workspace.keys()].flatMap((dir) => manifestProblems(root, dir, dirs)),
    ...sourceProblems(root, workspace, dirs),
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const found = problems();
  if (found.length > 0) {
    console.error(`Afhængighedstjek fejlede:\n${found.map((p) => `  - ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log('Afhængighedstjek OK.');
}
