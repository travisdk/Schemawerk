// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findSourceMaps } from './sourcemaps.mjs';

let dir;
const put = (name, text) => writeFileSync(join(dir, name), text);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sourcemaps-'));
  mkdirSync(join(dir, 'assets'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('kontrollen for source maps', () => {
  it('finder .map-filer og kommentarer, også indlejrede', () => {
    put('assets/a.js.map', '{}');
    put('assets/b.js', 'run();\n//# sourceMappingURL=b.js.map\n');
    put('assets/c.js', 'run();//# sourceMappingURL=data:application/json;base64,e30=');
    put('assets/d.css', 'a{}\n/*# sourceMappingURL=d.css.map */\n');
    expect(findSourceMaps(dir).map((f) => relative(dir, f).split(sep).join('/'))).toEqual([
      'assets/a.js.map',
      'assets/b.js',
      'assets/c.js',
      'assets/d.css',
    ]);
  });

  it('godtager kode, der blot nævner ordet', () => {
    put('assets/a.js', 'const key = "sourceMappingURL=";\nrun(key);\n');
    expect(findSourceMaps(dir)).toEqual([]);
  });

  it('web og desktop bygger uden source maps', () => {
    for (const app of ['web', 'desktop']) {
      const config = readFileSync(
        new URL(`../apps/${app}/vite.config.ts`, import.meta.url),
        'utf8',
      );
      expect(config, app).toContain('sourcemap: false');
    }
  });
});
