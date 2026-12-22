// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { MARKER_IDS } from '@schemawerk/core';
import {
  ICON_TABLE,
  markerForName,
  markerNameIn,
  normalizeName,
  type IconFormat,
} from './icon-table';
import { decorDataOf, decorEmojis, splitLeadingEmojis, withEmojis } from './emoji-decor';

const FORMATS: IconFormat[] = ['freemind', 'xmind', 'markdown', 'mermaid', 'plantuml'];

describe('oversættelsestabellen', () => {
  it('dækker præcis de markører Schemawerk kender', () => {
    const inTable = ICON_TABLE.map((e) => e.marker).sort();
    expect(inTable).toEqual([...MARKER_IDS].sort());
  });

  it('er entydig i hver retning: navn → markør og markør → navn går op', () => {
    for (const format of FORMATS) {
      for (const entry of ICON_TABLE) {
        const name = markerNameIn(format, entry.marker);
        if (name === null) continue;
        expect(markerForName(format, name), `${format}:${name}`).toBe(entry.marker);
      }
    }
  });

  it('kender ikke ukendte navne', () => {
    expect(markerForName('freemind', 'does-not-exist')).toBeNull();
    expect(markerNameIn('xmind', 'priority:99')).toBeNull();
  });

  it('ignorerer variationsvælgeren i emojis', () => {
    expect(normalizeName('⚠️')).toBe(normalizeName('⚠'));
    expect(markerForName('markdown', '⚠')).toBe('status:warning');
  });

  it('har ingen markør uden navn i Markdown (så den altid kan skrives)', () => {
    const missing = ICON_TABLE.filter((e) => !e.names.markdown && e.marker.startsWith('priority'));
    expect(missing).toEqual([]);
  });

  it('oversætter FreeMind-ikoner og prioritet', () => {
    expect(markerForName('freemind', 'full-3')).toBe('priority:3');
    expect(markerForName('freemind', 'button_ok')).toBe('status:yes');
    expect(markerNameIn('freemind', 'face:angry')).toBe('smiley-angry');
  });
});

describe('emojis i tekst', () => {
  it('tager kendte markør-emojis fra starten og lader resten være tekst', () => {
    const split = splitLeadingEmojis('🚩 ✅ Vigtig opgave 🎉');
    expect(split.text).toBe('Vigtig opgave 🎉');
    expect(split.markers).toEqual(['flag:red', 'status:yes']);
    expect(split.icons).toEqual([]);
  });

  it('lader tekst uden emoji være og tager ikke emojis midt i teksten', () => {
    expect(splitLeadingEmojis('Plan 🚩')).toEqual({ text: 'Plan 🚩', icons: [], markers: [] });
  });

  it('en ukendt emoji bliver et emoji-ikon, ikke en markør', () => {
    const split = splitLeadingEmojis('🍕 Frokost');
    expect(split.icons).toEqual(['emoji:🍕']);
    expect(split.markers).toEqual([]);
    expect(split.text).toBe('Frokost');
  });

  it('samler emojis til tekst og tilbage igen', () => {
    expect(withEmojis('Titel', ['🚩', '🍕'])).toBe('🚩 🍕 Titel');
    expect(withEmojis('Titel', [])).toBe('Titel');
  });

  it('bygger node-data fra en split og læser markører tilbage fra en node', () => {
    const data = decorDataOf({ text: 'x', icons: ['emoji:🍕'], markers: ['flag:red'] });
    expect(data).toEqual({ icons: ['emoji:🍕'], markers: ['flag:red'] });
    expect(decorDataOf({ text: 'x', icons: [], markers: [] })).toEqual({});
    const node = {
      id: 'n',
      type: 'mindmap.topic',
      text: 'x',
      data: { icons: ['emoji:🍕', 'lucide:star'], markers: ['flag:red', 'bogus'] },
    };
    expect(decorEmojis(node)).toEqual(['🍕', '🚩']);
  });
});
