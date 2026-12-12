// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SourceFile } from '@schemawerk/core';

/** En mappe under `fixtures/` som kildefiler, med stier som når mappen vælges i programmet. */
export function fixtureFiles(name: string): SourceFile[] {
  const root = fileURLToPath(new URL('../../fixtures/', import.meta.url));
  return readdirSync(join(root, name), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name))
    .map((path) => ({
      path: relative(root, path).split('\\').join('/'),
      text: readFileSync(path, 'utf8'),
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}
