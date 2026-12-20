// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { captureIo, tempDirFactory } from '../testing/helpers';
import { run } from './run';
import { iconMarkupFor } from '../ops/icon-markup';

const tempDir = tempDirFactory();
let dir: string;
beforeEach(() => {
  dir = tempDir();
});

async function cli(args: string[]) {
  const io = captureIo('');
  const code = await run(args, io);
  return { code, out: io.stdout(), err: io.stderr() };
}

async function newMap(): Promise<string> {
  const swerk = join(dir, 'm.swerk');
  writeFileSync(
    join(dir, 'm.mm'),
    '<map version="freeplane 1.12.1"><node TEXT="Rod"><node TEXT="Barn"/><node TEXT="Andet"/></node></map>',
  );
  expect((await cli(['import', 'freemind', join(dir, 'm.mm'), '--out', swerk])).code).toBe(0);
  return swerk;
}

describe('ikoner og markører fra CLI', () => {
  it('set-marker sætter markøren, og en ny markør i samme kategori erstatter den gamle', async () => {
    const swerk = await newMap();
    expect((await cli(['set-marker', swerk, 'priority:2', 'Barn'])).code).toBe(0);
    expect((await cli(['set-marker', swerk, 'priority:5', 'Barn'])).code).toBe(0);
    const info = JSON.parse((await cli(['info', swerk, '--json'])).out);
    const barn = info.elements.find((e: { text: string }) => e.text === 'Barn');
    expect(barn.markers).toEqual(['priority:5']);
  });

  it('set-marker afviser et ukendt markør-id med gyldige eksempler', async () => {
    const swerk = await newMap();
    const r = await cli(['set-marker', swerk, 'priority:12', 'Barn']);
    expect(r.code).not.toBe(0);
    expect(r.err).toContain('Unknown marker');
    expect(r.err).toContain('priority:1');
  });

  it('set-marker på flere elementer er ét trin, og intet ændres når markøren allerede er der', async () => {
    const swerk = await newMap();
    const first = readFileSync(swerk, 'utf8');
    expect((await cli(['set-marker', swerk, 'flag:red', 'Barn', 'Andet'])).code).toBe(0);
    const set = JSON.parse((await cli(['info', swerk, '--json'])).out);
    expect(set.elements.filter((e: { markers?: string[] }) => e.markers).length).toBe(2);
    const again = await cli(['set-marker', swerk, 'flag:red', 'Barn']);
    expect(again.out).toContain('Nothing changed');
    expect(readFileSync(swerk, 'utf8')).not.toBe(first);
  });

  it('clear-marker fjerner markøren i den kategori, men lader de andre kategorier stå', async () => {
    const swerk = await newMap();
    await cli(['set-marker', swerk, 'priority:2', 'Barn']);
    await cli(['set-marker', swerk, 'status:yes', 'Barn']);
    expect((await cli(['clear-marker', swerk, 'priority', 'Barn'])).code).toBe(0);
    const barn = JSON.parse((await cli(['info', swerk, '--json'])).out).elements.find(
      (e: { text: string }) => e.text === 'Barn',
    );
    expect(barn.markers).toEqual(['status:yes']);
  });

  it('set-icon tilføjer Lucide-ikoner og emojis, og clear-icons fjerner dem', async () => {
    const swerk = await newMap();
    expect((await cli(['set-icon', swerk, 'rocket', 'Barn'])).code).toBe(0);
    expect((await cli(['set-icon', swerk, '🍕', 'Barn'])).code).toBe(0);
    const withIcons = JSON.parse((await cli(['info', swerk, '--json'])).out).elements.find(
      (e: { text: string }) => e.text === 'Barn',
    );
    expect(withIcons.icons).toEqual(['rocket', '🍕']);
    expect((await cli(['clear-icons', swerk, 'Barn'])).code).toBe(0);
    const cleared = JSON.parse((await cli(['info', swerk, '--json'])).out).elements.find(
      (e: { text: string }) => e.text === 'Barn',
    );
    expect(cleared.icons).toBeUndefined();
  });

  it('set-icon afviser noget der hverken er et Lucide-navn eller en emoji', async () => {
    const swerk = await newMap();
    const r = await cli(['set-icon', swerk, 'Not A Name!', 'Barn']);
    expect(r.code).not.toBe(0);
    expect(r.err).toContain('Lucide name');
  });

  it('info viser ikon- og markørnavne men aldrig selve data (uden base64)', async () => {
    const swerk = await newMap();
    await cli(['set-marker', swerk, 'face:happy', 'Barn']);
    await cli(['set-icon', swerk, 'rocket', 'Barn']);
    const text = await cli(['info', swerk]);
    expect(text.code).toBe(0);
    expect(JSON.stringify(JSON.parse((await cli(['info', swerk, '--json'])).out))).not.toMatch(
      /<svg|data:/,
    );
  });

  it('export --format svg tegner Lucide-ikonet som vektor', async () => {
    const swerk = await newMap();
    await cli(['set-icon', swerk, 'rocket', 'Barn']);
    const svg = await cli(['export', swerk, '--format', 'svg']);
    expect(svg.code).toBe(0);
    expect(svg.out).toContain('data-node');
    expect(svg.out).toContain('scale(');
  });

  it('iconMarkupFor finder geometrien for Lucide- og Tabler-ikoner og udelader ukendte', () => {
    const markup = iconMarkupFor([
      'lucide:rocket',
      'tabler:cloud',
      'lucide:no-such-icon-xyz',
      'tabler:no-such-icon-xyz',
      'emoji:🚀',
    ]);
    expect(markup.get('lucide:rocket')).toMatch(/<path/);
    expect(markup.get('tabler:cloud')).toMatch(/<path/);
    expect(markup.has('lucide:no-such-icon-xyz')).toBe(false);
    expect(markup.has('tabler:no-such-icon-xyz')).toBe(false);
    expect(markup.has('emoji:🚀')).toBe(false);
  });
});
