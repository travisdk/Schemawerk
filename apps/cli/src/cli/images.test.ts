// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { captureIo, tempDirFactory } from '../testing/helpers';
import { run } from './run';

const tempDir = tempDirFactory();
let dir: string;
beforeEach(() => {
  dir = tempDir();
});

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="10" height="10"/></svg>';

async function cli(args: string[]) {
  const io = captureIo('');
  const code = await run(args, io);
  return { code, out: io.stdout(), err: io.stderr() };
}

function mindMapWith(file: string, text: string) {
  writeFileSync(file, text);
}

describe('billeder fra CLI', () => {
  it('set-image lægger et billede på en node, og info viser id, type og størrelse uden data', async () => {
    const swerk = join(dir, 'm.swerk');
    const pic = join(dir, 'pic.svg');
    writeFileSync(pic, SVG);
    mindMapWith(
      join(dir, 'm.mm'),
      '<map version="freeplane 1.12.1"><node TEXT="Rod"><node TEXT="Barn"/></node></map>',
    );
    expect((await cli(['import', 'freemind', join(dir, 'm.mm'), '--out', swerk])).code).toBe(0);
    const set = await cli(['set-image', swerk, 'Barn', pic]);
    expect(set.code).toBe(0);
    const info = await cli(['info', swerk, '--json']);
    const parsed = JSON.parse(info.out);
    expect(parsed.counts.images).toBe(1);
    expect(parsed.images[0]).toMatchObject({ type: 'image/svg+xml', width: 200, height: 100 });
    expect(info.out).not.toContain('PHN2Zy');
    const text = await cli(['info', swerk]);
    expect(text.out).toMatch(/Images: {4}1 \(/);
  });

  it('set-image afviser en fil der er større end 2048 px, med en tydelig besked', async () => {
    const swerk = join(dir, 'm.swerk');
    mindMapWith(join(dir, 'm.mm'), '<map version="freeplane 1.12.1"><node TEXT="Rod"/></map>');
    await cli(['import', 'freemind', join(dir, 'm.mm'), '--out', swerk]);
    const big = join(dir, 'big.svg');
    writeFileSync(big, '<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="10"/>');
    const r = await cli(['set-image', swerk, 'Rod', big]);
    expect(r.code).not.toBe(0);
    expect(r.err).toContain('2048');
  });

  it('set-image --remove fjerner billedet', async () => {
    const swerk = join(dir, 'm.swerk');
    const pic = join(dir, 'pic.svg');
    writeFileSync(pic, SVG);
    mindMapWith(join(dir, 'm.mm'), '<map version="freeplane 1.12.1"><node TEXT="Rod"/></map>');
    await cli(['import', 'freemind', join(dir, 'm.mm'), '--out', swerk]);
    await cli(['set-image', swerk, 'Rod', pic]);
    expect((await cli(['set-image', swerk, 'Rod', '--remove'])).code).toBe(0);
    expect(JSON.parse((await cli(['info', swerk, '--json'])).out).counts.images).toBe(0);
  });

  it('eksport til .mm skriver Images-mappen ved siden af filen, og import læser den igen', async () => {
    const swerk = join(dir, 'm.swerk');
    const pic = join(dir, 'pic.svg');
    writeFileSync(pic, SVG);
    mindMapWith(join(dir, 'm.mm'), '<map version="freeplane 1.12.1"><node TEXT="Rod"/></map>');
    await cli(['import', 'freemind', join(dir, 'm.mm'), '--out', swerk]);
    await cli(['set-image', swerk, 'Rod', pic]);
    const out = join(dir, 'ud', 'kort.mm');
    mkdirSync(join(dir, 'ud'));
    const exp = await cli(['export', swerk, '--format', 'freemind', '--out', out]);
    expect(exp.code).toBe(0);
    const images = join(dir, 'ud', 'Images');
    expect(existsSync(images)).toBe(true);
    const [file] = readdirSync(images);
    expect(file).toMatch(/\.svg$/);
    expect(readFileSync(out, 'utf8')).toContain('URI="Images/');
    const back = join(dir, 'tilbage.swerk');
    const imp = await cli(['import', 'freemind', out, '--out', back]);
    expect(imp.code).toBe(0);
    expect(imp.err).toBe('');
    expect(JSON.parse((await cli(['info', back, '--json'])).out).counts.images).toBe(1);
  });

  it('eksport af et format uden billeder med billeder i dokumentet giver en advarsel', async () => {
    const swerk = join(dir, 'm.swerk');
    const pic = join(dir, 'pic.svg');
    writeFileSync(pic, SVG);
    mindMapWith(join(dir, 'm.mm'), '<map version="freeplane 1.12.1"><node TEXT="Rod"/></map>');
    await cli(['import', 'freemind', join(dir, 'm.mm'), '--out', swerk]);
    await cli(['set-image', swerk, 'Rod', pic]);
    const r = await cli(['export', swerk, '--format', 'opml']);
    expect(r.err).toContain('image(s) cannot be shown');
  });
});
