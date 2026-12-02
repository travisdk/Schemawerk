// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  RECENT_ICONS_KEY,
  RECENT_ICONS_LIMIT,
  readRecentIcons,
  rememberIcon,
  type KeyValueStorage,
} from './recent-icons';

function memory(initial?: string): KeyValueStorage & { value: string | null } {
  const store = { value: initial ?? null };
  return {
    get value() {
      return store.value;
    },
    getItem: (key) => (key === RECENT_ICONS_KEY ? store.value : null),
    setItem: (key, value) => {
      if (key === RECENT_ICONS_KEY) store.value = value;
    },
  };
}

describe('senest brugte ikoner', () => {
  it('det nyeste ligger først, uden dubletter', () => {
    const storage = memory();
    rememberIcon('lucide:star', storage);
    rememberIcon('emoji:🍕', storage);
    expect(rememberIcon('lucide:star', storage)).toEqual(['lucide:star', 'emoji:🍕']);
  });

  it('listen er begrænset, og ugyldige lagrede værdier springes over', () => {
    const storage = memory();
    for (let i = 0; i < RECENT_ICONS_LIMIT + 5; i++) rememberIcon(`lucide:n${i}`, storage);
    expect(readRecentIcons(storage)).toHaveLength(RECENT_ICONS_LIMIT);
    expect(readRecentIcons(memory('{"ikke":"en liste"}'))).toEqual([]);
    expect(readRecentIcons(memory('[1,"lucide:star",null]'))).toEqual(['lucide:star']);
    expect(readRecentIcons(memory('ikke json'))).toEqual([]);
  });

  it('fungerer uden lager (fx blokeret localStorage)', () => {
    expect(rememberIcon('lucide:star', null)).toEqual(['lucide:star']);
  });
});
