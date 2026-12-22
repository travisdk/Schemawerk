// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createCodeImportService } from '@schemawerk/code-sync';
import type { CodeImportService } from '@schemawerk/core';
import csharp from 'tree-sitter-c-sharp/tree-sitter-c_sharp.wasm?url';
import typescript from 'tree-sitter-typescript/tree-sitter-typescript.wasm?url';
import runtime from 'web-tree-sitter/web-tree-sitter.wasm?url';

/** Wasm-filerne er med i buildet (Vite giver dem en adresse); der hentes intet udefra. */
const URLS = { runtime, csharp, typescript } as const;

export function loadCodeImportService(): Promise<CodeImportService> {
  return Promise.resolve(
    createCodeImportService(async (name) => {
      const response = await fetch(URLS[name]);
      if (!response.ok) throw new Error(`Cannot load ${name} (${response.status})`);
      return new Uint8Array(await response.arrayBuffer());
    }),
  );
}
