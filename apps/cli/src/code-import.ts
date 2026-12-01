// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCodeImportService, languageOf } from '@schemawerk/code';
import type { CodeImportOptions, ImportResult, SourceFile } from '@schemawerk/core';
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
    } else if (languageOf(relative)) out.push({ path: relative, text: readFileSync(path, 'utf8') });
  }
}

/** En fil eller en mappe (rekursivt) som kildefiler. */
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
  if (files.length === 0) throw new UserError(`No C# or TypeScript files were found in ${path}.`);
  return files;
}

export function importCode(
  files: readonly SourceFile[],
  options: CodeImportOptions,
): Promise<ImportResult> {
  return createCodeImportService(loadWasm)
    .import(files, options)
    .catch((error: unknown) => {
      throw error instanceof UserError ? error : new UserError((error as Error).message);
    });
}
