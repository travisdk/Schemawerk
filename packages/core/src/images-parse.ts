// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  base64ToBytes,
  assetIdFor,
  MAX_IMAGE_BYTES,
  IMAGE_MIME_TYPES,
  sniffImageMime,
  type DocumentAssets,
  type ImageAsset,
  type ImageMime,
} from './images';
import { sha256Hex } from './sha256';
import { sanitizeSvgReport } from './svg-sanitize';
import { t } from './messages';
import type { ValidationIssue } from './validation';

/**
 * Læser dokumentets `assets` ved indlæsning. Hvert billede kontrolleres: type, indhold, størrelse, hash (så id'et
 * passer til indholdet) og for SVG at den allerede er renset. Et ugyldigt billede er en fejl i filen.
 */

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function parseAsset(id: string, raw: unknown, issues: ValidationIssue[]): ImageAsset | null {
  const path = `assets.${id}`;
  const fail = (message: string) => {
    issues.push({ path, message });
    return null;
  };
  if (!isObject(raw)) return fail(t('image.mustBeObject'));
  const mime = raw.mime;
  if (typeof mime !== 'string' || !(IMAGE_MIME_TYPES as readonly string[]).includes(mime))
    return fail(t('image.badMime'));
  const { width, height, hash, data } = raw;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    (width as number) < 1 ||
    (height as number) < 1
  )
    return fail(t('image.badSize'));
  if (typeof hash !== 'string' || typeof data !== 'string') return fail(t('image.badData'));
  const bytes = base64ToBytes(data);
  if (!bytes) return fail(t('image.badData'));
  if (bytes.length > MAX_IMAGE_BYTES) return fail(t('image.tooLarge'));
  if (sha256Hex(bytes) !== hash || assetIdFor(hash) !== id) return fail(t('image.hashMismatch'));
  const actual = sniffImageMime(bytes) as ImageMime | null;
  if (actual !== mime) return fail(t('image.badMime'));
  if (mime === 'image/svg+xml') {
    const text = new TextDecoder().decode(bytes);
    const report = sanitizeSvgReport(text);
    if (!report || report.removed > 0) return fail(t('image.notCleanSvg'));
  }
  return { mime: mime as ImageMime, width: width as number, height: height as number, hash, data };
}

/** Læser `assets`-sektionen; manglende giver et tomt sæt. Problemer samles i `issues`. */
export function parseAssets(raw: unknown, issues: ValidationIssue[]): DocumentAssets {
  if (raw === undefined) return {};
  if (!isObject(raw)) {
    issues.push({ path: 'assets', message: t('validation.mustBeObject') });
    return {};
  }
  const out: Record<string, ImageAsset> = {};
  for (const [id, value] of Object.entries(raw)) {
    const asset = parseAsset(id, value, issues);
    if (asset) out[id] = asset;
  }
  return out;
}
