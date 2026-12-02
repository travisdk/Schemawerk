// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  MARKER_IDS,
  isMarkerId,
  markerCategoryOf,
  markerId,
  markerLabel,
  nextMarkerId,
  normalizeMarkers,
  withMarker,
  withoutCategory,
} from './markers';
import { emojiRef, lucideRef, normalizeIcons, parseIcon } from './icons';

describe('markører', () => {
  it('katalogets id-er er kategori:værdi og unikke', () => {
    expect(new Set(MARKER_IDS).size).toBe(MARKER_IDS.length);
    expect(MARKER_IDS).toContain('priority:9');
    expect(MARKER_IDS).toContain('progress:0');
    expect(MARKER_IDS.filter((m) => m.startsWith('flag:'))).toHaveLength(6);
    expect(MARKER_IDS.filter((m) => m.startsWith('star:'))).toHaveLength(6);
  });

  it("kategorien findes ud fra id'et, ukendte id'er afvises", () => {
    expect(markerCategoryOf('face:sad')).toBe('face');
    expect(markerCategoryOf('priority:10')).toBeNull();
    expect(isMarkerId('status:idea')).toBe(true);
    expect(isMarkerId('status:ukendt')).toBe(false);
    expect(isMarkerId(3)).toBe(false);
  });

  it('højst én markør pr. kategori: en ny erstatter den gamle på samme plads', () => {
    const start = ['flag:red', 'priority:2', 'status:idea'];
    expect(withMarker(start, 'priority:5')).toEqual(['flag:red', 'priority:5', 'status:idea']);
    expect(withMarker(start, 'flag:blue')).toEqual(['flag:blue', 'priority:2', 'status:idea']);
    expect(withMarker(start, 'face:happy')).toEqual([...start, 'face:happy']);
  });

  it("withMarker ignorerer ukendte id'er, og withoutCategory fjerner kun den kategori", () => {
    expect(withMarker(['flag:red'], 'nope:x')).toEqual(['flag:red']);
    expect(withoutCategory(['flag:red', 'priority:2'], 'priority')).toEqual(['flag:red']);
  });

  it('næste værdi i kategorien går rundt, og uden markør starter den første', () => {
    expect(nextMarkerId('progress', null)).toBe('progress:0');
    expect(nextMarkerId('progress', 'progress:25')).toBe('progress:50');
    expect(nextMarkerId('progress', 'progress:100')).toBe('progress:0');
    expect(nextMarkerId('priority', 'priority:9')).toBe('priority:1');
    expect(markerId('face', 'angry')).toBe('face:angry');
  });

  it('normalisering fjerner ukendte og dubletter i samme kategori', () => {
    expect(normalizeMarkers(['priority:1', 'priority:2', 'x', 'flag:red', 'flag:red'])).toEqual([
      'priority:1',
      'flag:red',
    ]);
    expect(normalizeMarkers('priority:1')).toEqual([]);
  });

  it('alle markører har en oversat tekst', () => {
    for (const id of MARKER_IDS) expect(markerLabel(id).length).toBeGreaterThan(0);
    expect(markerLabel('priority:3')).toBe('Priority 3');
  });
});

describe('ikoner', () => {
  it('gemmes som navne: lucide-navn eller emoji', () => {
    expect(parseIcon(lucideRef('rocket'))).toEqual({ kind: 'lucide', name: 'rocket' });
    expect(parseIcon(emojiRef('🚀'))).toEqual({ kind: 'emoji', text: '🚀' });
    expect(parseIcon('lucide:Rocket')).toBeNull();
    expect(parseIcon('lucide:../x')).toBeNull();
    expect(parseIcon('emoji:')).toBeNull();
    expect(parseIcon('svg:<path/>')).toBeNull();
  });

  it('normalisering beholder rækkefølgen, dropper dubletter og ugyldige, og stopper ved grænsen', () => {
    expect(normalizeIcons(['lucide:b', 'bad', 'lucide:a', 'lucide:b'])).toEqual([
      'lucide:b',
      'lucide:a',
    ]);
    const many = Array.from({ length: 12 }, (_, i) => `lucide:i${i}`);
    expect(normalizeIcons(many)).toHaveLength(8);
    expect(normalizeIcons('lucide:a')).toEqual([]);
  });
});
