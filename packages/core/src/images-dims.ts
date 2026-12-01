// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImageMime } from './images';

/**
 * Billedets størrelse ud fra filens header, uden at afkode det. Bruges hvor der ikke er et canvas (CLI og
 * import), og til at kontrollere en fil før den gemmes. Ukendt eller ødelagt header giver null.
 */

const u32be = (b: Uint8Array, i: number) =>
  ((b[i] ?? 0) << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0);
const u16be = (b: Uint8Array, i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
const u16le = (b: Uint8Array, i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, i: number) =>
  (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8) | ((b[i + 2] ?? 0) << 16);

function png(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 24 || u32be(b, 12) !== 0x49484452) return null; // "IHDR"
  return { width: u32be(b, 16), height: u32be(b, 20) };
}

function gif(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 10) return null;
  return { width: u16le(b, 6), height: u16le(b, 8) };
}

function jpeg(b: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1] ?? 0;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) };
    i += 2 + u16be(b, i + 2);
  }
  return null;
}

function webp(b: Uint8Array): { width: number; height: number } | null {
  const chunk = String.fromCharCode(b[12] ?? 0, b[13] ?? 0, b[14] ?? 0, b[15] ?? 0);
  if (chunk === 'VP8X') return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  if (chunk === 'VP8L') {
    const bits = u32le(b, 21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8 ') return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  return null;
}

const u32le = (b: Uint8Array, i: number) =>
  ((b[i] ?? 0) | ((b[i + 1] ?? 0) << 8) | ((b[i + 2] ?? 0) << 16) | ((b[i + 3] ?? 0) << 24)) >>> 0;

/** Størrelsen på en SVG: width/height, ellers viewBox. */
function svg(text: string): { width: number; height: number } | null {
  const root = /<svg\b[^>]*>/i.exec(text)?.[0] ?? '';
  const num = (name: string) => {
    const m = new RegExp(`\\s${name}\\s*=\\s*["']\\s*([0-9.]+)`, 'i').exec(root);
    return m ? Number(m[1]) : null;
  };
  const w = num('width');
  const h = num('height');
  if (w && h) return { width: Math.round(w), height: Math.round(h) };
  const vb = /viewBox\s*=\s*["']\s*[-0-9.]+[\s,]+[-0-9.]+[\s,]+([0-9.]+)[\s,]+([0-9.]+)/i.exec(
    root,
  );
  if (vb) return { width: Math.round(Number(vb[1])), height: Math.round(Number(vb[2])) };
  return null;
}

/** Størrelsen i pixels for et billede af den givne type, eller null hvis den ikke kan læses. */
export function imageDimensions(
  bytes: Uint8Array,
  mime: ImageMime,
): { width: number; height: number } | null {
  const size =
    mime === 'image/png'
      ? png(bytes)
      : mime === 'image/gif'
        ? gif(bytes)
        : mime === 'image/jpeg'
          ? jpeg(bytes)
          : mime === 'image/webp'
            ? webp(bytes)
            : svg(new TextDecoder().decode(bytes));
  return size && size.width > 0 && size.height > 0 ? size : null;
}
