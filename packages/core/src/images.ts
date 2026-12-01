// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { sha256Hex } from './sha256';
import type { DiagramDocument } from './model';

/**
 * Billeder i dokumentet. Et billede ligger i dokumentets `assets` (indhold som base64) og refereres af
 * elementerne via id. Samme indhold får samme id (hashen), så et billede kun gemmes én gang.
 */

export const IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
] as const;
export type ImageMime = (typeof IMAGE_MIME_TYPES)[number];

export interface ImageAsset {
  readonly mime: ImageMime;
  readonly width: number;
  readonly height: number;
  /** SHA-256 af indholdet (hex). Id'et afledes af den. */
  readonly hash: string;
  /** Indholdet som base64 (uden data:-præfiks). */
  readonly data: string;
}

export type DocumentAssets = Readonly<Record<string, ImageAsset>>;

/** Et billede må højst fylde så meget efter komprimering (ellers afvises det). */
export const MAX_IMAGE_BYTES = 2_000_000;
/** Ved indsættelse nedskaleres den længste side til højst dette. */
export const MAX_IMAGE_SIDE = 2048;
/** Standardbredden et billede får i diagrammet ved indsættelse (i pixels i diagrammet). */
export const DEFAULT_IMAGE_WIDTH = 240;
/** Over denne størrelse komprimeres et billede ved indsættelse (fotos). */
export const COMPRESS_ABOVE_BYTES = 500_000;

export const assetIdFor = (hash: string) => `img-${hash.slice(0, 24)}`;

/** Filtypen ud fra de første bytes (ikke ud fra filnavnet). Ukendt giver null. */
export function sniffImageMime(bytes: Uint8Array): ImageMime | null {
  const at = (i: number) => bytes[i] ?? -1;
  if (at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return 'image/png';
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg';
  if (at(0) === 0x47 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x38) return 'image/gif';
  if (
    at(0) === 0x52 &&
    at(1) === 0x49 &&
    at(2) === 0x46 &&
    at(3) === 0x46 &&
    at(8) === 0x57 &&
    at(9) === 0x45 &&
    at(10) === 0x42 &&
    at(11) === 0x50
  )
    return 'image/webp';
  const head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return null;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : B64[c & 63];
  }
  return out;
}

/** Afkoder base64; ugyldige tegn giver null. */
export function base64ToBytes(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 !== 0) return null;
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let at = 0;
  for (let i = 0; i < text.length; i += 4) {
    const n = [0, 1, 2, 3].map((k) => (text[i + k] === '=' ? 0 : B64.indexOf(text[i + k] ?? '')));
    const bits = ((n[0] ?? 0) << 18) | ((n[1] ?? 0) << 12) | ((n[2] ?? 0) << 6) | (n[3] ?? 0);
    const triple = [(bits >> 16) & 255, (bits >> 8) & 255, bits & 255];
    for (let k = 0; k < 3 && at < out.length; k++) out[at++] = triple[k] ?? 0;
  }
  return out;
}

/** En data:-adresse for et billede (bruges til visning, SVG-eksport og genindlæsning). */
export const assetDataUrl = (asset: ImageAsset) => `data:${asset.mime};base64,${asset.data}`;

/** Ét billede der er gemt i dokumentet, identificeret af id'et. */
export function assetOf(doc: DiagramDocument, id: string): ImageAsset | undefined {
  return doc.assets?.[id];
}

/** Id'erne på de billeder noderne bruger. */
export function referencedAssetIds(doc: DiagramDocument): Set<string> {
  const used = new Set<string>();
  for (const node of doc.nodes) {
    const id = node.data.image;
    if (typeof id === 'string') used.add(id);
  }
  return used;
}

/** Dokumentet uden ubrugte billeder (ved gem: billeder der ikke længere er i brug fjernes). */
export function pruneAssets(doc: DiagramDocument): DiagramDocument {
  if (!doc.assets || Object.keys(doc.assets).length === 0) return doc;
  const used = referencedAssetIds(doc);
  const kept = Object.fromEntries(Object.entries(doc.assets).filter(([id]) => used.has(id)));
  return Object.keys(kept).length === Object.keys(doc.assets).length
    ? doc
    : { ...doc, assets: kept };
}

/** Et bille som asset: hashen og id'et afledes af indholdet. */
export function makeAsset(
  bytes: Uint8Array,
  mime: ImageMime,
  width: number,
  height: number,
): { id: string; asset: ImageAsset } {
  const hash = sha256Hex(bytes);
  return { id: assetIdFor(hash), asset: { mime, width, height, hash, data: bytesToBase64(bytes) } };
}
