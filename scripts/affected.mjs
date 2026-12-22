// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Fra ændrede filer til det der skal testes. Ren logik. I tvivlstilfælde vælges alt.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { AREA_PACKAGES, SPEC_AREAS } from './e2e-areas.mjs';

/** Mapperne med en package.json: `dir` selv, ellers dem under den (packages/diagrams/er). */
function packageDirs(root, dir) {
  if (existsSync(join(root, dir, 'package.json'))) return [dir];
  return readdirSync(join(root, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'node_modules')
    .flatMap((entry) => packageDirs(root, `${dir}/${entry.name}`));
}

/** Pakkerne i monorepoet: mappe → navn og de mapper den afhænger af. */
export function readWorkspace(root) {
  const dirs = ['packages', 'apps', 'bench'].flatMap((parent) => packageDirs(root, parent));
  const manifests = dirs.map((dir) => ({
    dir,
    manifest: JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8')),
  }));
  const dirOf = new Map(manifests.map((m) => [m.manifest.name, m.dir]));
  return new Map(
    manifests.map(({ dir, manifest }) => {
      const all = { ...manifest.dependencies, ...manifest.devDependencies };
      const deps = Object.keys(all)
        .map((name) => dirOf.get(name))
        .filter(Boolean);
      return [dir, { name: manifest.name, deps }];
    }),
  );
}

/** Pakkerne selv og alle der (direkte eller indirekte) afhænger af dem. */
export function withDependents(changed, workspace) {
  const result = new Set(changed);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [dir, { deps }] of workspace)
      if (!result.has(dir) && deps.some((d) => result.has(d))) {
        result.add(dir);
        grew = true;
      }
  }
  return result;
}

const isDocs = (file) => file.endsWith('.md') || file.startsWith('docs/');
/** Spærreklinkens liste ændrer ingen opførsel; `size:check` kontrollerer den. */
const isInert = (file) => isDocs(file) || file === 'scripts/size-baseline.json';
const isTest = (file) => /\.test\.(ts|tsx|mjs)$/.test(file);

export const packageOf = (file, workspace) =>
  [...workspace.keys()].find((dir) => file.startsWith(`${dir}/`)) ?? null;

/** Hvilke pakker der skal typecheckes og unit-testes. */
export function selectPackages(files, workspace) {
  const code = files.filter((f) => !isInert(f));
  const outside = code.filter((f) => !packageOf(f, workspace));
  if (outside.length > 0) return { all: true, reason: outside[0], packages: [...workspace.keys()] };
  const changed = new Set(code.map((f) => packageOf(f, workspace)));
  return { all: false, reason: null, packages: [...withDependents(changed, workspace)].sort() };
}

/** Hvad én ændret fil betyder for web-e2e: ingenting, en testfil, et område eller alt. */
function e2eEffect(file) {
  if (isInert(file) || isTest(file)) return {};
  const spec = /^apps\/web\/e2e\/([^/]+\.spec\.ts)(-snapshots\/.*)?$/.exec(file)?.[1];
  if (spec) return spec in SPEC_AREAS ? { spec } : { all: true };
  const dir = Object.keys(AREA_PACKAGES).find((d) => file.startsWith(`${d}/src/`));
  return dir ? { dir } : { all: true };
}

/** Hvilke web-e2e-filer der skal køres. `specs` er tom, når intet i browseren er berørt. */
export function selectSpecs(files, workspace) {
  const effects = files.map((file) => ({ file, ...e2eEffect(file) }));
  const global = effects.find((e) => e.all);
  const every = Object.keys(SPEC_AREAS).sort();
  if (global) return { all: true, reason: global.file, areas: [], specs: every };
  const dirs = new Set(effects.map((e) => e.dir).filter(Boolean));
  const areas = new Set(
    [...withDependents(dirs, workspace)].map((d) => AREA_PACKAGES[d]).filter(Boolean),
  );
  const specs = new Set(effects.map((e) => e.spec).filter(Boolean));
  if (areas.size > 0)
    for (const [spec, own] of Object.entries(SPEC_AREAS))
      if (own.some((a) => a === '*' || areas.has(a))) specs.add(spec);
  return { all: false, reason: null, areas: [...areas].sort(), specs: [...specs].sort() };
}

/** Filer hvor en ændring kan påvirke ydelsen, så `pnpm bench` bør køres. */
export const PERF_PATHS =
  /(layout|route|ortho|arrange|geometry|obstacle|label-placement|canvas|Canvas|store|-slice|Minimap|minimap|useViewport|useDragPreview|command)[^/]*\.(ts|tsx)$/;

export const perfFiles = (files) =>
  files.filter((f) => !isTest(f) && !f.includes('/e2e/') && PERF_PATHS.test(f));
