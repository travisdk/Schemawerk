// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { KEYWORDS } from '@schemawerk/icons';
import { iconMarkupFor } from './icon-library';
import { lucideNames } from './lucide-library';
import { loadTabler, tablerIndex } from './tabler-library';

describe('ikonkataloget i editoren', () => {
  it('hvert søgeord peger på et ikon, der findes i Lucide eller Tabler', async () => {
    const lucide = new Set(await lucideNames());
    const tabler = new Set((await tablerIndex()).map(([name]) => name));
    const missing = [...KEYWORDS.keys()].filter((name) => !lucide.has(name) && !tabler.has(name));
    expect(missing).toEqual([]);
  });

  it('Tabler-ikonet har tegning, og markup nøgles på sæt og navn', async () => {
    expect((await loadTabler('stopwatch'))?.length).toBeGreaterThan(0);
    expect(await loadTabler('no-such-tabler-icon')).toBeNull();
    const markup = await iconMarkupFor([
      'tabler:stopwatch',
      'lucide:rocket',
      'tabler:no-such-tabler-icon',
      'emoji:🚀',
    ]);
    expect([...markup.keys()].sort()).toEqual(['lucide:rocket', 'tabler:stopwatch']);
    expect(markup.get('tabler:stopwatch')).toMatch(/<path/);
  });
});
