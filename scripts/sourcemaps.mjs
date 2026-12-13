#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Fejler, hvis et build indeholder source maps: .map-filer eller sourceMappingURL-kommentarer.
// Uden argumenter kontrolleres web, demo, desktop og kommandolinjen; alle skal være bygget.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BUILDS = ['apps/web/dist', 'dist/demo', 'apps/desktop/dist', 'apps/cli/dist'];

const CODE = /\.(js|mjs|cjs|css|html)$/;
// Kun rigtige kommentarer sidst på en linje; et bibliotek må gerne have teksten i en streng.
const COMMENT = /(\/\/[#@] sourceMappingURL=\S+|\/\*[#@] sourceMappingURL=[^*]+\*\/)\s*$/m;

/** Filer i mappen, der er eller henviser til et source map. */
export function findSourceMaps(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    if (entry.name.endsWith('.map')) found.push(path);
    else if (CODE.test(entry.name) && COMMENT.test(readFileSync(path, 'utf8'))) found.push(path);
  }
  return found.sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2).length > 0 ? process.argv.slice(2) : BUILDS;
  let failed = false;
  for (const dir of dirs) {
    const path = join(ROOT, dir);
    // Kommandolinjen bygges ikke af pnpm verify; de øvrige skal findes.
    if (!existsSync(path)) {
      if (dir === 'apps/cli/dist') continue;
      console.error(`${dir} findes ikke; byg den først.`);
      failed = true;
      continue;
    }
    const maps = findSourceMaps(path);
    for (const file of maps) console.error(`Source map: ${relative(ROOT, file)}`);
    failed ||= maps.length > 0;
    if (maps.length === 0) console.log(`${dir}: ingen source maps.`);
  }
  if (failed) process.exit(1);
}
