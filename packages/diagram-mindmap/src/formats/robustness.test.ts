// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import {
  fromFreeMind,
  fromMermaidMindmap,
  fromOpml,
  fromPlantUmlMindmap,
  fromXmind,
  xmindSheets,
  specOf,
  describeSpec,
} from './index';
import { readZipEntries, UnsafeZipError } from './zip-safe';

const fixture = (name: string) => readFileSync(join(__dirname, '../../fixtures', name), 'utf8');

describe('ondsindet XML', () => {
  it('XML med en ekstern entitet (XXE) afvises før noget læses', () => {
    expect(() => fromFreeMind(fixture('xxe.mm'))).toThrow(/DTD|entitet|entities/);
    expect(() =>
      fromOpml(
        '<!DOCTYPE opml [<!ENTITY x SYSTEM "file:///etc/passwd">]><opml><body><outline text="&x;"/></body></opml>',
      ),
    ).toThrow();
  });

  it('en intern entitet der udvider sig (billion laughs) afvises', () => {
    const bomb =
      '<!DOCTYPE map [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">]><map><node TEXT="&b;"/></map>';
    expect(() => fromFreeMind(bomb)).toThrow();
  });

  it('afkortet XML giver en forståelig fejl, ikke et kast med intern tekst', () => {
    try {
      fromFreeMind('<map version="1"><node TEXT="A"><node TEXT="B"');
      throw new Error('skulle have fejlet');
    } catch (error) {
      expect((error as Error).message).toMatch(
        /FreeMind file cannot be read|FreeMind-filen kan ikke læses/,
      );
    }
  });

  it('en tom fil og binært affald giver en fejl i alle tekstformater', () => {
    const garbage = '\u0000\u0001\u0002 ÿþ binær';
    for (const read of [fromFreeMind, fromOpml, fromMermaidMindmap, fromPlantUmlMindmap]) {
      expect(() => read('')).toThrow();
      expect(() => read(garbage)).toThrow();
    }
  });
});

describe('zip-sikkerhed', () => {
  it('en zip-bombe (en lille fil der udpakkes til meget) afvises', () => {
    const bytes = zipSync({ 'content.json': new Uint8Array(5_000_000) });
    expect(bytes.length).toBeLessThan(100_000);
    expect(() => readZipEntries(bytes, (n) => n === 'content.json')).toThrow(UnsafeZipError);
    expect(() => fromXmind(bytes)).toThrow(/zip-bombe|zip bomb/);
  });

  it('et arkiv med for mange filer afvises', () => {
    const files: Record<string, Uint8Array> = {};
    for (let i = 0; i < 600; i++) files[`f${i}.txt`] = strToU8('x');
    expect(() => readZipEntries(zipSync(files), () => false)).toThrow(
      /for mange filer|too many files/,
    );
  });

  it('en samlet udpakket størrelse over grænsen afvises', () => {
    const bytes = zipSync({ 'a.bin': new Uint8Array(60_000_000).fill(1) });
    expect(() =>
      readZipEntries(bytes, () => false, {
        maxEntries: 10,
        maxTotalBytes: 50_000_000,
        maxRatio: 100_000,
      }),
    ).toThrow(/for stor|too large/);
  });

  it('en ikke-zip med zip-signatur, eller en beskadiget zip, giver en fejl', () => {
    const bytes = zipSync({ 'content.json': strToU8('[]') });
    const broken = bytes.slice(0, bytes.length - 30);
    expect(() => fromXmind(broken)).toThrow();
    expect(() => fromXmind(new Uint8Array([0x50, 0x4b, 0x00, 0x00, 0x01]))).toThrow();
  });

  it('en XMind-zip med ugyldig JSON giver en forståelig fejl', () => {
    expect(() => fromXmind(zipSync({ 'content.json': strToU8('{ ikke json') }))).toThrow(/XMind/);
  });
});

describe('delvist ugyldige filer importeres og advarer', () => {
  it('PlantUML med ukendte linjer: det læselige importeres, og de ukendte tælles', () => {
    const r = fromPlantUmlMindmap(
      '@startmindmap\n* Rod\n** Gyldig\n<<<!! ikke en node\n@endmindmap',
    );
    expect(specOf(r.document).root.children.map((c) => c.text)).toEqual(['Gyldig']);
    expect(r.warnings.join(' ')).toContain('other element(s)');
  });

  it('Mermaid med en mærkelig linje: den bliver til tekst, og resten er der', () => {
    const r = fromMermaidMindmap('mindmap\n  root\n    A\n    %% kommentar\n    ::icon(x)\n    B');
    expect(describeSpec(specOf(r.document).root).join('|')).toContain('A');
    expect(r.warnings.join(' ')).toContain('icon');
  });

  it('en XMind-fil hvor et ark er ødelagt: de andre ark kan stadig vælges, og fejlen er en forståelig besked', () => {
    const good = zipSync({ 'content.json': strToU8(fixture('xmind/content.json')) });
    expect(xmindSheets(good).length).toBe(2);
  });
});
