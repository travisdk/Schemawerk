// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkSums, writeSums } from './checksums.mjs';

describe('SHA256SUMS', () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'schemawerk-sums-'));
    writeFileSync(join(dir, 'a.deb'), 'a');
    writeFileSync(join(dir, 'b.zip'), 'b');
    writeSums(dir);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('passer til de filer, den er lavet af', () => {
    expect(() => checkSums(dir)).not.toThrow();
  });

  it('fanger ændrede, manglende og ukendte filer', () => {
    writeFileSync(join(dir, 'a.deb'), 'ændret');
    expect(() => checkSums(dir)).toThrow('passer ikke');
    rmSync(join(dir, 'a.deb'));
    expect(() => checkSums(dir)).toThrow('passer ikke');
    writeFileSync(join(dir, 'a.deb'), 'a');
    writeFileSync(join(dir, 'ekstra'), 'x');
    expect(() => checkSums(dir)).toThrow('passer ikke');
  });
});
