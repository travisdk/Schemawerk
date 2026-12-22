// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createCodeImportService,
  isMsbuildFile,
  isSolutionFile,
  languageOf,
} from '@schemawerk/code-sync';
import type {
  CodeClassChoices,
  CodeImportOptions,
  CodeUpdateResult,
  DiagramDocument,
  ImportResult,
  SourceFile,
} from '@schemawerk/core';
import { checkProjects, leftOut } from './code-filter';
import { UserError } from './types';

const FILES = {
  runtime: 'web-tree-sitter.wasm',
  csharp: 'tree-sitter-c_sharp.wasm',
  typescript: 'tree-sitter-typescript.wasm',
} as const;

const here = dirname(fileURLToPath(import.meta.url));

/** Wasm-filerne ligger ved siden af den byggede fil (dist/wasm); i udvikling hentes de fra pakkerne. */
function wasmCandidates(name: keyof typeof FILES): string[] {
  const require = createRequire(import.meta.url);
  const candidates = [join(here, 'wasm', FILES[name])];
  try {
    candidates.push(
      name === 'runtime'
        ? require.resolve('web-tree-sitter/web-tree-sitter.wasm')
        : join(
            dirname(
              require.resolve(
                `tree-sitter-${name === 'csharp' ? 'c-sharp' : 'typescript'}/package.json`,
              ),
            ),
            FILES[name],
          ),
    );
  } catch {
    // Pakken er ikke installeret: kun den medfølgende kopi findes.
  }
  return candidates;
}

function loadWasm(name: keyof typeof FILES): Promise<Uint8Array> {
  for (const path of wasmCandidates(name)) {
    try {
      return Promise.resolve(new Uint8Array(readFileSync(path)));
    } catch {
      // Prøv næste.
    }
  }
  return Promise.reject(
    new UserError(`The parser file ${FILES[name]} is missing; rebuild with "pnpm build:cli".`),
  );
}

const SKIPPED = new Set(['node_modules', 'bin', 'obj', '.git', 'dist', 'build']);

function collect(dir: string, prefix: string, out: SourceFile[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const relative = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!SKIPPED.has(entry.name)) collect(path, relative, out);
    } else if (languageOf(relative) || isMsbuildFile(relative) || isSolutionFile(relative))
      out.push({ path: relative, text: readFileSync(path, 'utf8') });
  }
}

const ANCESTOR_FILES = [
  'Directory.Build.props',
  'Directory.Build.targets',
  'Directory.Packages.props',
];
const MAX_LEVELS = 12;

/**
 * Projektfilerne ovenfor det valgte: Directory.Build.props m.fl. i mapperne opad, og den nærmeste
 * `.csproj`, hvis det valgte ikke selv har en (en undermappe i et projekt). Stierne er relative til
 * mappen over det valgte (`../Directory.Build.props`), som kildefilernes er.
 */
function ancestorProjectFiles(start: string, hasProject: boolean): SourceFile[] {
  const out: SourceFile[] = [];
  let needProject = !hasProject;
  let dir = resolve(start);
  for (let level = 0; level < MAX_LEVELS; level++) {
    const prefix = level === 0 ? '' : `${'../'.repeat(level - 1)}..`;
    const at = (name: string) => (prefix ? `${prefix}/${name}` : name);
    const names = [...ANCESTOR_FILES];
    if (needProject) {
      const project = readdirSync(dir).find((n) => n.toLowerCase().endsWith('.csproj'));
      if (project) {
        names.push(project);
        needProject = false;
      }
    }
    for (const name of names)
      if (existsSync(join(dir, name)))
        out.push({ path: at(name), text: readFileSync(join(dir, name), 'utf8') });
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return out;
}

/** En fil eller en mappe (rekursivt) som kildefiler, med projektfilerne (også ovenfor mappen). */
export function readSourceFiles(path: string): SourceFile[] {
  let stat;
  try {
    stat = statSync(path);
  } catch {
    throw new UserError(`File or folder not found: ${path}`);
  }
  const files: SourceFile[] = [];
  if (stat.isDirectory()) collect(path, basename(path), files);
  else files.push({ path: basename(path), text: readFileSync(path, 'utf8') });
  if (!files.some((f) => languageOf(f.path)))
    throw new UserError(`No C# or TypeScript files were found in ${path}.`);
  if (!files.some((f) => f.path.endsWith('.cs'))) return files;
  const hasProject = files.some((f) => f.path.toLowerCase().endsWith('.csproj'));
  files.push(...ancestorProjectFiles(dirname(resolve(path)), hasProject));
  return files;
}

/** Kildefilerne fra en husket placering (en mappe eller enkelte filer), eller null. */
export function tryReadSources(paths: readonly string[]): SourceFile[] | null {
  try {
    return paths.flatMap(readSourceFiles);
  } catch {
    return null;
  }
}

const service = () => createCodeImportService(loadWasm);

const asUserError = (error: unknown): never => {
  throw error instanceof UserError ? error : new UserError((error as Error).message);
};

export function importCode(
  files: readonly SourceFile[],
  options: CodeImportOptions,
): Promise<ImportResult> {
  return service().import(files, options).catch(asUserError);
}

export function updateFromCode(
  current: DiagramDocument,
  files: readonly SourceFile[],
  options: CodeImportOptions,
  choices?: CodeClassChoices,
): Promise<CodeUpdateResult> {
  return service().update(current, files, options, choices).catch(asUserError);
}

/** Valgene et klassediagram husker, eller null. */
export const classChoicesOf = (current: DiagramDocument) => service().classChoicesOf(current);

export interface FocusedImport extends ImportResult {
  /** Hvad fokus udelod (klassediagrammer), fx `18 test, 14 handler`; ellers tom. */
  readonly leftOut: string;
}

/** Importerer med fokus og fortæller, hvad der ikke kom med. Filerne parses kun én gang. */
export async function importFocused(
  files: readonly SourceFile[],
  options: CodeImportOptions,
): Promise<FocusedImport> {
  const code = service();
  if (options.target !== 'class') return { ...(await importCode(files, options)), leftOut: '' };
  const outline = await code.outline(files, options).catch(asUserError);
  checkProjects(options.filter ?? {}, outline);
  const result = await code.import(files, options).catch(asUserError);
  return { ...result, leftOut: leftOut(outline) };
}
