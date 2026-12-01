// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { sha256Hex } from './sha256';

describe('sha256Hex', () => {
  it('giver de kendte værdier for tom tekst og "abc"', () => {
    expect(sha256Hex(new Uint8Array())).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('en længere besked over flere blokke', () => {
    const text = new TextEncoder().encode(
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
    );
    expect(sha256Hex(text)).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('samme indhold giver samme hash, og forskelligt indhold giver en anden', () => {
    const a = new Uint8Array(5000).fill(7);
    expect(sha256Hex(a)).toBe(sha256Hex(new Uint8Array(a)));
    expect(sha256Hex(a)).not.toBe(sha256Hex(new Uint8Array(5000).fill(8)));
  });
});
