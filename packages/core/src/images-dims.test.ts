// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { imageDimensions } from './images-dims';

const pngHeader = (w: number, h: number) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(b.buffer);
  view.setUint32(16, w);
  view.setUint32(20, h);
  return b;
};

describe('imageDimensions', () => {
  it('PNG læses fra IHDR', () =>
    expect(imageDimensions(pngHeader(640, 480), 'image/png')).toEqual({ width: 640, height: 480 }));

  it('GIF læses fra den logiske skærm', () => {
    const b = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 200, 0, 100, 0]);
    expect(imageDimensions(b, 'image/gif')).toEqual({ width: 200, height: 100 });
  });

  it('JPEG: SOF-markøren giver størrelsen', () => {
    const b = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x01, 0x00, 0x02, 0x80, 3,
    ]);
    expect(imageDimensions(b, 'image/jpeg')).toEqual({ width: 640, height: 256 });
  });

  it('SVG: width/height eller viewBox', () => {
    expect(
      imageDimensions(new TextEncoder().encode('<svg width="30" height="20"/>'), 'image/svg+xml'),
    ).toEqual({ width: 30, height: 20 });
    expect(
      imageDimensions(new TextEncoder().encode('<svg viewBox="0 0 50 25"/>'), 'image/svg+xml'),
    ).toEqual({ width: 50, height: 25 });
  });

  it('ødelagte eller tomme headers giver null', () => {
    expect(imageDimensions(new Uint8Array(4), 'image/png')).toBeNull();
    expect(imageDimensions(pngHeader(0, 5), 'image/png')).toBeNull();
    expect(imageDimensions(new Uint8Array([0xff, 0xd8]), 'image/jpeg')).toBeNull();
  });
});
