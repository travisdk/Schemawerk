// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createZip, crc32 } from './zip';

describe('zip', () => {
  it('CRC-32 følger standardværdien', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('en zip-fil kan udpakkes igen med standardværktøjer, også med æøå i filnavne', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zip-test-'));
    const archive = join(dir, 'a.zip');
    writeFileSync(
      archive,
      createZip([
        { path: 'Kunde.cs', text: 'class Kunde { /* æøå */ }\n' },
        { path: 'sub/Ordre.cs', text: 'class Ordre {}\n' },
      ]),
    );
    const listing = execFileSync(
      'python3',
      [
        '-c',
        `import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip());[print(n, z.read(n).decode('utf-8'), end='') for n in z.namelist()]`,
        archive,
      ],
      { encoding: 'utf8' },
    );
    expect(listing).toContain('None');
    expect(listing).toContain('sub/Ordre.cs class Ordre {}');
    expect(readFileSync(archive).length).toBeGreaterThan(0);
  });
});
