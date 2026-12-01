// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  assetIdFor,
  base64ToBytes,
  bytesToBase64,
  makeAsset,
  pruneAssets,
  sniffImageMime,
} from './images';
import { createDocument, type DiagramDocument } from './model';

const bytes = (...values: number[]) => new Uint8Array(values);

describe('filtype', () => {
  it('genkender PNG, JPEG, GIF, WebP og SVG ud fra indholdet', () => {
    expect(sniffImageMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d))).toBe('image/png');
    expect(sniffImageMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImageMime(bytes(0x47, 0x49, 0x46, 0x38, 0x39))).toBe('image/gif');
    expect(sniffImageMime(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(sniffImageMime(new TextEncoder().encode('<?xml version="1.0"?><svg xmlns="x"/>'))).toBe(
      'image/svg+xml',
    );
  });

  it('andet (også en .png-endelse på tekst) er ikke et billede', () => {
    expect(sniffImageMime(new TextEncoder().encode('Hej, jeg er ikke et billede'))).toBeNull();
    expect(sniffImageMime(bytes())).toBeNull();
  });
});

describe('base64', () => {
  it('kodning og afkodning giver de samme bytes, også ved længder der ikke er delelige med 3', () => {
    for (const length of [0, 1, 2, 3, 4, 100, 1001]) {
      const data = new Uint8Array(length).map((_, i) => (i * 37) & 255);
      expect(base64ToBytes(bytesToBase64(data))).toEqual(data);
    }
    expect(bytesToBase64(new TextEncoder().encode('Man'))).toBe('TWFu');
  });

  it('ugyldig base64 afvises', () => {
    expect(base64ToBytes('ab$d')).toBeNull();
    expect(base64ToBytes('abc')).toBeNull();
  });
});

describe('deduplikering', () => {
  it('samme indhold giver samme id, og forskelligt indhold et andet', () => {
    const a = makeAsset(bytes(1, 2, 3), 'image/png', 1, 1);
    const b = makeAsset(bytes(1, 2, 3), 'image/png', 1, 1);
    const c = makeAsset(bytes(1, 2, 4), 'image/png', 1, 1);
    expect(a.id).toBe(b.id);
    expect(a.id).not.toBe(c.id);
    expect(a.id).toBe(assetIdFor(a.asset.hash));
  });
});

describe('oprydning af ubrugte billeder', () => {
  const base = (): DiagramDocument => {
    const doc = createDocument({ id: 'd', diagramType: 'mindmap', title: 'T' });
    const asset = makeAsset(bytes(9, 9), 'image/png', 1, 1);
    return {
      ...doc,
      nodes: [{ id: 'n', type: 'mindmap.root', text: 'R', data: { image: asset.id } }],
      assets: { [asset.id]: asset.asset, 'img-ubrugt': asset.asset },
    };
  };

  it('billeder der ingen node bruger, fjernes; brugte bliver', () => {
    const pruned = pruneAssets(base());
    expect(Object.keys(pruned.assets ?? {})).toHaveLength(1);
  });

  it('uden ubrugte billeder returneres dokumentet uændret', () => {
    const doc = base();
    const clean = pruneAssets({
      ...doc,
      assets: {
        [makeAsset(bytes(9, 9), 'image/png', 1, 1).id]: makeAsset(bytes(9, 9), 'image/png', 1, 1)
          .asset,
      },
    });
    expect(pruneAssets(clean)).toBe(clean);
  });
});
