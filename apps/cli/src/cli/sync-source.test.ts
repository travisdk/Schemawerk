// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { captureIo, tempDirFactory } from '../testing/helpers';
import { run } from './run';

const tempDir = tempDirFactory();

async function cli(args: string[]) {
  const io = captureIo('');
  const code = await run(args, io);
  return { code, out: io.stdout(), err: io.stderr() };
}

const source = (extra = '') => `public class Customer { public int Id {get;set;} ${extra} }`;

/** Et projekt med kode i `<base>/<name>` og en importeret diagramfil ved siden af. */
async function project(base: string, name: string, out: string) {
  const code = join(base, name);
  mkdirSync(code, { recursive: true });
  writeFileSync(join(code, 'Shop.cs'), source());
  expect((await cli(['import', 'csharp', code, '--out', out])).code).toBe(0);
  return code;
}

const codeSource = (file: string) =>
  (JSON.parse(readFileSync(file, 'utf8')) as { metadata: { codeSource?: string[] } }).metadata
    .codeSource;

describe('sync uden mappe', () => {
  it('bruger placeringen fra importen og skriver kun en relativ sti i filen', async () => {
    const dir = tempDir();
    const out = join(dir, 'a.swerk');
    const code = await project(dir, 'App', out);
    expect(codeSource(out)).toEqual(['App']);
    expect(readFileSync(out, 'utf8')).not.toContain(dir);

    writeFileSync(join(code, 'Shop.cs'), source('public string Name {get;set;}'));
    const synced = await cli(['sync', out]);
    expect(synced.code, synced.err).toBe(0);
    expect(synced.err).toContain(`source: ${code}`);
    expect(synced.out).toContain('added member Customer.Name');
    expect(readFileSync(out, 'utf8')).not.toContain(dir);
  });

  it('gemmer ingen sti i filen, når koden ligger uden for filens træ', async () => {
    const elsewhere = tempDir();
    const out = join(tempDir(), 'a.swerk');
    await project(elsewhere, 'Hemmelig', out);
    expect(codeSource(out)).toBeUndefined();
    expect(readFileSync(out, 'utf8')).not.toContain(elsewhere);
    // Den huskes alligevel lokalt.
    expect((await cli(['sync', out, '--check'])).code).toBe(0);
  });

  it('siger hvor koden lå, når den er flyttet, og husker den nye mappe', async () => {
    const elsewhere = tempDir();
    const out = join(tempDir(), 'a.swerk');
    const code = await project(elsewhere, 'App', out);
    renameSync(code, join(elsewhere, 'Flyttet'));
    const gone = await cli(['sync', out]);
    expect(gone.code).not.toBe(0);
    expect(gone.err).toContain(`can no longer be read from ${code}`);

    expect((await cli(['sync', out, join(elsewhere, 'Flyttet')])).code).toBe(0);
    expect((await cli(['sync', out, '--check'])).err).toContain('Flyttet');
  });

  it('følger en delt mappe via den relative sti', async () => {
    const dir = tempDir();
    const first = join(dir, 'first');
    mkdirSync(first);
    await project(first, 'App', join(first, 'a.swerk'));
    renameSync(first, join(dir, 'moved'));
    const result = await cli(['sync', join(dir, 'moved', 'a.swerk'), '--check']);
    expect(result.code, result.err).toBe(0);
    // Den relative sti opløses med / som skilletegn, også på Windows.
    expect(result.err.replaceAll('\\', '/')).toContain(
      join(dir, 'moved', 'App').replaceAll('\\', '/'),
    );
  });

  it('--forget glemmer både den lokale og den relative sti', async () => {
    const dir = tempDir();
    const out = join(dir, 'a.swerk');
    await project(dir, 'App', out);
    expect((await cli(['sync', out, '--forget'])).code).toBe(0);
    expect(codeSource(out)).toBeUndefined();
    const result = await cli(['sync', out]);
    expect(result.code).not.toBe(0);
    expect(result.err).toContain('none is remembered');
    rmSync(dir, { recursive: true, force: true });
  });
});
