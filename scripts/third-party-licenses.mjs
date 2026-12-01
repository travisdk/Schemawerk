#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Genererer THIRD_PARTY_LICENSES.txt for alle tredjepartskomponenter der
// distribueres med Schemawerk: npm-produktionsafhængigheder (også transitive,
// også gennem workspace-pakkerne) i web- og desktop-buildet, og Rust-crates
// der linkes ind i Tauri-binæren (alle platforme).
//
//   node scripts/third-party-licenses.mjs           skriver filen
//   node scripts/third-party-licenses.mjs --check   fejler ved copyleft/ukendt
//                                                   licens, manglende licenstekst
//                                                   eller en forældet fil
//
// Udeladt (distribueres ikke): dev-afhængigheder, @types/* (kun typer),
// Rust build-afhængigheder og proc-macro-crates (kører kun ved kompilering).

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = join(ROOT, 'THIRD_PARTY_LICENSES.txt');
const APPS = ['apps/web', 'apps/desktop', 'apps/cli'];
const TAURI_DIR = join(ROOT, 'apps/desktop/src-tauri');

/**
 * Licenser der er forenelige med et lukket, proprietært produkt (tilladende
 * licenser). OFL-1.1 gælder skrifttyper, som må medfølge med licensteksten.
 */
const PERMISSIVE = new Set([
  '0BSD',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BSL-1.0',
  'CC0-1.0',
  'ISC',
  'MIT',
  'MIT-0',
  'OFL-1.1',
  'Unicode-3.0',
  'Unicode-DFS-2016',
  'Unlicense',
  'Zlib',
]);

/**
 * Godkendte undtagelser: svag copyleft på filniveau (MPL-2.0). Uændrede filer
 * må indgå i et lukket produkt, når licensteksten medfølger og kilden er
 * tilgængelig (crates.io). Nye pakker med sådanne licenser skal godkendes her.
 */
const APPROVED_EXCEPTIONS = new Map([
  ['cssparser', 'MPL-2.0'],
  ['selectors', 'MPL-2.0'],
  ['dtoa-short', 'MPL-2.0'],
  ['option-ext', 'MPL-2.0'],
]);

const LICENSE_FILE = /^(licen[cs]e|copying|notice|copyright|unlicense)([-._].*)?$/i;

// --- npm -------------------------------------------------------------------

function findPackage(fromDir, name) {
  let dir = realpathSync(fromDir);
  for (;;) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

function npmPackages() {
  const found = new Map();
  const visit = (dir) => {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const key = `${pkg.name}@${pkg.version}`;
    if (found.has(key)) return;
    const external = dir.includes(`${'node_modules'}`);
    found.set(key, { pkg, dir, external });
    const deps = { ...pkg.dependencies, ...pkg.optionalDependencies };
    for (const name of Object.keys(pkg.peerDependencies ?? {})) {
      if (!pkg.peerDependenciesMeta?.[name]?.optional) deps[name] = true;
    }
    for (const name of Object.keys(deps)) {
      const resolved = findPackage(dir, name);
      if (resolved) visit(resolved);
      else if (!pkg.optionalDependencies?.[name])
        throw new Error(`npm-pakken ${name} (krævet af ${key}) er ikke installeret`);
    }
  };
  for (const app of APPS) visit(join(ROOT, app));
  return [...found.values()]
    .filter((p) => p.external && !p.pkg.name.startsWith('@types/'))
    .map(({ pkg, dir }) => ({
      ecosystem: 'npm',
      name: pkg.name,
      version: pkg.version,
      license: typeof pkg.license === 'string' ? pkg.license : null,
      homepage:
        repoUrl(pkg.repository) ?? pkg.homepage ?? `https://www.npmjs.com/package/${pkg.name}`,
      authors: [pkg.author, ...(pkg.contributors ?? [])]
        .map((a) => (typeof a === 'string' ? a : a?.name))
        .filter(Boolean),
      dir,
    }));
}

function repoUrl(repository) {
  const url = typeof repository === 'string' ? repository : repository?.url;
  if (!url) return null;
  return url
    .replace(/^git\+/, '')
    .replace(/\.git$/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^github:/, 'https://github.com/');
}

// --- Rust ------------------------------------------------------------------

function cratePackages() {
  const metadata = JSON.parse(
    execFileSync('cargo', ['metadata', '--format-version', '1', '--locked'], {
      cwd: TAURI_DIR,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  );
  const packages = new Map(metadata.packages.map((p) => [p.id, p]));
  const nodes = new Map(metadata.resolve.nodes.map((n) => [n.id, n]));
  const root = metadata.resolve.root;
  const seen = new Set();
  const stack = [root];
  while (stack.length > 0) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const dep of nodes.get(id)?.deps ?? []) {
      // Kun almindelige afhængigheder (ikke build- eller dev-afhængigheder).
      if (dep.dep_kinds.some((k) => k.kind === null)) stack.push(dep.pkg);
    }
  }
  seen.delete(root);
  return [...seen]
    .map((id) => packages.get(id))
    .filter((p) => !p.targets.some((t) => t.kind.includes('proc-macro')))
    .map((p) => ({
      ecosystem: 'crates.io',
      name: p.name,
      version: p.version,
      license: p.license ?? null,
      homepage: p.repository ?? p.homepage ?? `https://crates.io/crates/${p.name}`,
      authors: p.authors ?? [],
      dir: dirname(p.manifest_path),
      licenseFile: p.license_file ? join(dirname(p.manifest_path), p.license_file) : null,
    }));
}

// --- Licensudtryk ----------------------------------------------------------

/** Normaliserer gamle skrivemåder ("MIT/Apache-2.0", "Apache-2.0 / MIT"). */
function normalize(expression) {
  return expression.replace(/\s*\/\s*/g, ' OR ').trim();
}

/** Parser et SPDX-udtryk til et træ: { id } | { op: 'AND'|'OR', args }. */
function parseExpression(expression) {
  const tokens = normalize(expression).match(/\(|\)|[^\s()]+/g) ?? [];
  let i = 0;
  const primary = () => {
    const token = tokens[i++];
    if (token === '(') {
      const inner = orExpr();
      i++; // ')'
      return inner;
    }
    if (tokens[i] === 'WITH') {
      i++;
      return { id: `${token} WITH ${tokens[i++]}` };
    }
    return { id: token };
  };
  const andExpr = () => {
    const args = [primary()];
    while (tokens[i] === 'AND') {
      i++;
      args.push(primary());
    }
    return args.length === 1 ? args[0] : { op: 'AND', args };
  };
  const orExpr = () => {
    const args = [andExpr()];
    while (tokens[i] === 'OR') {
      i++;
      args.push(andExpr());
    }
    return args.length === 1 ? args[0] : { op: 'OR', args };
  };
  return orExpr();
}

function acceptable(tree, name) {
  if ('id' in tree) {
    const base = tree.id.replace(/ WITH .*/, '');
    return PERMISSIVE.has(base) || APPROVED_EXCEPTIONS.get(name) === tree.id;
  }
  return tree.op === 'AND'
    ? tree.args.every((t) => acceptable(t, name))
    : tree.args.some((t) => acceptable(t, name));
}

function licenseIds(tree) {
  return 'id' in tree ? [tree.id.replace(/ WITH .*/, '')] : tree.args.flatMap(licenseIds);
}

// --- Licenstekster ---------------------------------------------------------

function licenseFiles(item) {
  const files = new Set();
  if (item.licenseFile && existsSync(item.licenseFile)) files.add(item.licenseFile);
  for (const file of readdirSync(item.dir)) {
    if (LICENSE_FILE.test(file) && !file.endsWith('.spdx')) files.add(join(item.dir, file));
  }
  return [...files].sort();
}

/**
 * Standardtekster til pakker uden egen licensfil, hentet fra andre pakker i
 * samme afhængighedsgraf med en entydig licensfil for den licens.
 */
function standardTexts(items) {
  const patterns = {
    MIT: /^licen[cs]e[-._]mit(\.(md|txt))?$/i,
    'Apache-2.0': /^licen[cs]e[-._]apache(-2\.0)?(\.(md|txt))?$/i,
    'Unicode-3.0': /^licen[cs]e[-._]unicode(\.(md|txt))?$/i,
    'BSD-3-Clause': /^licen[cs]e[-._]bsd(-3-clause)?(\.(md|txt))?$/i,
    Zlib: /^licen[cs]e[-._]zlib(\.(md|txt))?$/i,
    Unlicense: /^unlicense(\.(md|txt))?$/i,
  };
  const texts = new Map();
  for (const item of [...items].sort((a, b) => key(a).localeCompare(key(b), 'en'))) {
    for (const file of readdirSync(item.dir)) {
      for (const [id, pattern] of Object.entries(patterns)) {
        if (!texts.has(id) && pattern.test(file))
          texts.set(id, readFileSync(join(item.dir, file), 'utf8'));
      }
    }
    // Pakker med én licens og én licensfil (fx MPL-2.0).
    const files = licenseFiles(item);
    const single = item.license && /^[\w.-]+$/.test(item.license) ? item.license : null;
    if (
      single &&
      files.length === 1 &&
      !texts.has(single) &&
      single !== 'MIT' &&
      !single.startsWith('BSD')
    )
      texts.set(single, readFileSync(files[0], 'utf8'));
  }
  // Kun selve licensvilkårene: copyright-linjer fra den pakke teksten stammer fra fjernes.
  for (const [id, text] of texts) {
    texts.set(
      id,
      text
        .split('\n')
        .filter((line) => !/^\s*(copyright\b|\(c\)|©|all rights reserved\.?\s*$)/i.test(line))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    );
  }
  return texts;
}

const key = (item) => `${item.ecosystem}:${item.name}@${item.version}`;

function render(items) {
  const fallback = standardTexts(items);
  const problems = [];
  const sections = [];
  for (const item of items) {
    const label = `${item.name}@${item.version} (${item.ecosystem})`;
    if (!item.license) {
      problems.push(`${label}: ingen licens angivet`);
      continue;
    }
    const tree = parseExpression(item.license);
    if (!acceptable(tree, item.name))
      problems.push(
        `${label}: licensen "${item.license}" er ikke godkendt (copyleft eller ukendt)`,
      );
    const files = licenseFiles(item);
    let body;
    if (files.length > 0) {
      body = files
        .map((f) => `--- ${relative(item.dir, f)} ---\n\n${readFileSync(f, 'utf8').trim()}\n`)
        .join('\n');
    } else {
      const ids = [...new Set(licenseIds(tree))];
      const missing = ids.filter((id) => !fallback.has(id));
      if (missing.length === ids.length)
        problems.push(`${label}: ingen licenstekst fundet (${missing.join(', ')})`);
      body = ids
        .filter((id) => fallback.has(id))
        .map(
          (id) =>
            `--- ${id} (standardtekst; pakken indeholder ingen licensfil) ---\n\n${fallback.get(id).trim()}\n`,
        )
        .join('\n');
    }
    sections.push(
      [
        '='.repeat(78),
        `${item.name} ${item.version}`,
        `License: ${item.license}`,
        ...(item.authors.length > 0 ? [`Authors: ${item.authors.join(', ')}`] : []),
        `Source: ${item.ecosystem} – ${item.homepage}`,
        '='.repeat(78),
        '',
        body,
      ].join('\n'),
    );
  }
  const npmCount = items.filter((i) => i.ecosystem === 'npm').length;
  const header = [
    'Schemawerk – Third-party software notices and licenses',
    '',
    'Schemawerk is proprietary software. Copyright (c) 2026 Henrik Juhl. All rights reserved.',
    'It includes the third-party components listed below, each licensed under its own terms.',
    'Nothing in the Schemawerk license limits the rights granted by these licenses.',
    '',
    `Components: ${npmCount} npm packages and ${items.length - npmCount} Rust crates.`,
    'Source code for components under MPL-2.0 is available unmodified from the listed source.',
    '',
    'This file is generated by scripts/third-party-licenses.mjs – do not edit by hand.',
    '',
  ].join('\n');
  return { text: `${header}\n${sections.join('\n')}`, problems };
}

// --- Selvtest af licensreglerne ---------------------------------------------

function selfTest() {
  const cases = [
    ['MIT', 'x', true],
    ['MIT OR Apache-2.0', 'x', true],
    ['MIT/Apache-2.0', 'x', true],
    ['(MIT OR Apache-2.0) AND Unicode-3.0', 'x', true],
    ['Apache-2.0 WITH LLVM-exception OR MIT', 'x', true],
    ['MIT OR Apache-2.0 OR LGPL-2.1-or-later', 'x', true],
    ['GPL-3.0-only', 'x', false],
    ['AGPL-3.0', 'x', false],
    ['LGPL-2.1-or-later', 'x', false],
    ['EPL-2.0', 'x', false],
    ['MIT AND GPL-2.0', 'x', false],
    ['MPL-2.0', 'ny-pakke', false],
    ['MPL-2.0', 'cssparser', true],
    ['SEE LICENSE IN LICENSE', 'x', false],
  ];
  for (const [expression, name, expected] of cases) {
    if (acceptable(parseExpression(expression), name) !== expected)
      throw new Error(`Selvtest: "${expression}" (${name}) burde give ${expected}`);
  }
}

// --- Hovedprogram ----------------------------------------------------------

const check = process.argv.includes('--check');
selfTest();
const items = [...npmPackages(), ...cratePackages()].sort((a, b) =>
  key(a).localeCompare(key(b), 'en'),
);
const { text, problems } = render(items);

if (check) {
  const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : '';
  if (current !== text)
    problems.push('THIRD_PARTY_LICENSES.txt er forældet – kør: pnpm licenses:generate');
  if (problems.length > 0) {
    console.error('Licenstjek fejlede:\n' + problems.map((p) => `  - ${p}`).join('\n'));
    process.exit(1);
  }
  console.log(`Licenstjek OK: ${items.length} tredjepartskomponenter, alle godkendte licenser.`);
} else {
  if (problems.length > 0) {
    console.error('Advarsler:\n' + problems.map((p) => `  - ${p}`).join('\n'));
  }
  writeFileSync(OUTPUT, text);
  console.log(`Skrev ${relative(ROOT, OUTPUT)} med ${items.length} komponenter.`);
  if (problems.length > 0) process.exit(1);
}
