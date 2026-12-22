// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Bundler kommandolinjen til én fil (dist/schemawerk.mjs), så den kan køres med almindelig Node.
import { chmodSync, copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const outfile = fileURLToPath(new URL('./dist/schemawerk.mjs', import.meta.url));
/**
 * unicode-properties (PDF-skrifterne) læser i Node en datafil fra disken, som ikke følger med
 * bundtet; pakkens browserudgave har de samme data bygget ind.
 */
function inlineUnicodeData() {
  return {
    name: 'inline-unicode-data',
    setup(esbuild) {
      esbuild.onResolve({ filter: /^#binary-trie$/ }, (args) => ({
        path: join(args.resolveDir, 'binaryTrie.browser.js'),
      }));
    },
  };
}

await build({
  entryPoints: [fileURLToPath(new URL('./src/main.ts', import.meta.url))],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module';\nconst require = __cr(import.meta.url);",
  },
  logLevel: 'warning',
  plugins: [inlineUnicodeData()],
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
for (const source of sources) copyFileSync(source, join(wasmDir, basename(source)));

// Skrifterne og webp-afkoderen til PDF-eksport (samme liste som i @schemawerk/pdf).
const { ASSETS } = await import('../../packages/export/pdf/src/assets.ts');
const fontDir = join(dirname(outfile), 'fonts');
mkdirSync(fontDir, { recursive: true });
for (const asset of Object.values(ASSETS))
  copyFileSync(require.resolve(asset), join(fontDir, asset.split('/').pop() ?? ''));
