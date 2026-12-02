// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { searchIcons } from './icon-search';

const NAMES = ['rocket', 'arrow-left', 'arrow-right-circle', 'user-check', 'star'];

describe('søgning i ikoner', () => {
  it('alle ord i søgningen skal indgå i navnet (store og små bogstaver er ens)', () => {
    expect(searchIcons(NAMES, 'ARROW right', 'all')).toEqual(['arrow-right-circle']);
  });

  it('tom søgning giver alle navne, og kategorien begrænser resultatet', () => {
    expect(searchIcons(NAMES, '', 'all')).toEqual(NAMES);
    expect(searchIcons(NAMES, '', 'people')).toEqual(['user-check']);
  });

  it('ukendt søgning giver ingen navne', () => {
    expect(searchIcons(NAMES, 'nope', 'all')).toEqual([]);
  });
});
