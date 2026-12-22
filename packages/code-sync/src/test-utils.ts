// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SourceFile } from '@schemawerk/core';
import type { WasmLoader } from './wasm';

const here = dirname(fileURLToPath(import.meta.url));

const FILES = {
  runtime: 'web-tree-sitter/web-tree-sitter.wasm',
  csharp: 'tree-sitter-c-sharp/tree-sitter-c_sharp.wasm',
  typescript: 'tree-sitter-typescript/tree-sitter-typescript.wasm',
} as const;

/** Læser wasm-filerne fra node_modules (kun i tests; apps leverer dem fra deres build). */
export const nodeWasm: WasmLoader = async (name) => {
  return new Uint8Array(readFileSync(join(here, '..', 'node_modules', FILES[name])));
};

/** Alle filer i en fixture-mappe som kildefiler (relative stier). */
export function fixture(dir: string): SourceFile[] {
  const root = join(here, '..', 'fixtures', dir);
  const out: SourceFile[] = [];
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) walk(path);
      else
        out.push({
          path: relative(root, path).split('\\').join('/'),
          text: readFileSync(path, 'utf8'),
        });
    }
  };
  walk(root);
  return out;
}
