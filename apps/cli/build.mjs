// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Bundler kommandolinjen til én fil (dist/schemawerk.mjs), så den kan køres med almindelig Node.
import { chmodSync, copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

const outfile = new URL('./dist/schemawerk.mjs', import.meta.url).pathname;
await build({
  entryPoints: [new URL('./src/main.ts', import.meta.url).pathname],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module';\nconst require = __cr(import.meta.url);",
  },
  logLevel: 'warning',
});
chmodSync(outfile, 0o755);

// Grammatikkerne (wasm) følger med ved siden af den byggede fil; intet hentes ved kørsel.
const require = createRequire(import.meta.url);
const wasmDir = join(dirname(outfile), 'wasm');
mkdirSync(wasmDir, { recursive: true });
const sources = [
  require.resolve('web-tree-sitter/web-tree-sitter.wasm'),
  join(dirname(require.resolve('tree-sitter-c-sharp/package.json')), 'tree-sitter-c_sharp.wasm'),
  join(
    dirname(require.resolve('tree-sitter-typescript/package.json')),
    'tree-sitter-typescript.wasm',
  ),
];
for (const source of sources) copyFileSync(source, join(wasmDir, source.split('/').pop() ?? ''));
