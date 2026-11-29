// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Vite-plugin: lægger LICENSE og THIRD_PARTY_LICENSES.txt (fra roden) i
// buildets output og serverer dem under udvikling, så Om-dialogen kan vise
// dem både på web og i desktop-appen (hvor frontend-buildet er indlejret).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = {
  'LICENSE.txt': join(ROOT, 'LICENSE'),
  'THIRD_PARTY_LICENSES.txt': join(ROOT, 'THIRD_PARTY_LICENSES.txt'),
};

export function legalFiles() {
  return {
    name: 'schemawerk-legal-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.split('?')[0]?.replace(/^\//, '');
        const source = name ? FILES[name] : undefined;
        if (!source) return next();
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(readFileSync(source));
      });
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(FILES)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(source, 'utf8') });
      }
    },
  };
}
