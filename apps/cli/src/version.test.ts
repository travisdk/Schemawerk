// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERSION } from './version';

const ROOT = new URL('../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, ROOT), 'utf8');

describe('versionen', () => {
  it('er den samme alle steder, hvor den står', () => {
    const json = (path: string) => (JSON.parse(read(path)) as { version: string }).version;
    for (const path of [
      'package.json',
      'apps/web/package.json',
      'apps/desktop/package.json',
      'apps/desktop/src-tauri/tauri.conf.json',
    ])
      expect(json(path), path).toBe(VERSION);
    for (const path of ['apps/desktop/src-tauri/Cargo.toml', 'apps/desktop/src-tauri/Cargo.lock'])
      expect(read(path), path).toContain(`name = "schemawerk-desktop"\nversion = "${VERSION}"`);
    expect(read('CHANGELOG.md')).toContain(`## ${VERSION}`);
  });
});
