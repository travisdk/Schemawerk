// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { afterEach, describe, expect, it } from 'vitest';
import type { DiagramFragment } from '@schemawerk/core';
import {
  FRAGMENT_MARKER,
  PASTE_OFFSET,
  clearClipboard,
  clipboardEntry,
  fragmentForPaste,
  nextPasteOffset,
  parseFragment,
  storeFragment,
} from './clipboard';

afterEach(clearClipboard);

const fragment = { nodes: [{ id: 'a' }], edges: [] } as unknown as DiagramFragment;

describe('parseFragment', () => {
  it('læser et udsnit fra editorens JSON', () => {
    const text = JSON.stringify({ [FRAGMENT_MARKER]: fragment });
    expect(parseFragment(text)).toEqual(fragment);
  });

  it('afviser tekst uden markør, ugyldig JSON og udsnit uden lister', () => {
    expect(parseFragment('hej')).toBeNull();
    expect(parseFragment(`{"${FRAGMENT_MARKER}": `)).toBeNull();
    expect(
      parseFragment(JSON.stringify({ [FRAGMENT_MARKER]: { nodes: 1, edges: [] } })),
    ).toBeNull();
    expect(parseFragment(JSON.stringify({ [FRAGMENT_MARKER]: { nodes: [] } }))).toBeNull();
  });
});

describe('udklipsholderen', () => {
  it('er tom til start og gemmer en kopi med den tekst der skrives til systemet', () => {
    expect(clipboardEntry()).toBeNull();
    const text = storeFragment(fragment);
    expect(clipboardEntry()).toMatchObject({ fragment, text, pastes: 0 });
    expect(parseFragment(text)).toEqual(fragment);
  });

  it('en ny kopi erstatter den forrige', () => {
    storeFragment(fragment);
    const other = { nodes: [], edges: [] } as unknown as DiagramFragment;
    storeFragment(other);
    expect(clipboardEntry()?.fragment).toBe(other);
  });

  it('fragmentForPaste bruger editorens egen kopi, når teksten er den samme', () => {
    const text = storeFragment(fragment);
    expect(fragmentForPaste(text)).toBe(fragment);
  });

  it('fragmentForPaste læser ellers teksten fra systemet', () => {
    storeFragment(fragment);
    const foreign = JSON.stringify({ [FRAGMENT_MARKER]: { nodes: [], edges: [] } });
    expect(fragmentForPaste(foreign)).toEqual({ nodes: [], edges: [] });
    expect(fragmentForPaste('ikke et udsnit')).toBeNull();
  });
});

describe('nextPasteOffset', () => {
  it('rykker forskydningen et trin pr. indsættelse af samme kopi', () => {
    storeFragment(fragment);
    expect(nextPasteOffset(fragment)).toEqual({ x: PASTE_OFFSET, y: PASTE_OFFSET });
    expect(nextPasteOffset(fragment)).toEqual({ x: PASTE_OFFSET * 2, y: PASTE_OFFSET * 2 });
  });

  it('en ny kopi starter forfra, og et ukendt udsnit tæller ikke', () => {
    storeFragment(fragment);
    nextPasteOffset(fragment);
    nextPasteOffset(fragment);
    const other = { nodes: [], edges: [] } as unknown as DiagramFragment;
    expect(nextPasteOffset(other)).toEqual({ x: PASTE_OFFSET, y: PASTE_OFFSET });
    storeFragment(fragment);
    expect(nextPasteOffset(fragment)).toEqual({ x: PASTE_OFFSET, y: PASTE_OFFSET });
  });
});
