#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// pnpm build:demo: webdemoen til https://schemawerk.henrikjuhl.dk/app, skrevet til dist/demo.
// Indholdet af mappen kopieres til websitets /app.

import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSourceMaps } from './sourcemaps.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist/demo');
const args = ['--filter', '@schemawerk/web', 'exec', 'vite', 'build'];
const options = ['--mode', 'demo', '--base=/app/', '--outDir', OUT, '--emptyOutDir'];

execFileSync('pnpm', [...args, ...options], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production' },
});
const maps = findSourceMaps(OUT);
if (maps.length > 0) throw new Error(`Source maps i demoen:\n${maps.join('\n')}`);
console.log(`Demoen ligger i ${OUT}`);
