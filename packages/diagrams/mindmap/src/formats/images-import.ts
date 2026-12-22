// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  base64ToBytes,
  DEFAULT_IMAGE_WIDTH,
  imageDimensions,
  makeAsset,
  MAX_IMAGE_BYTES,
  sanitizeSvgReport,
  sniffImageMime,
  type ImageMime,
  type ImportResources,
} from '@schemawerk/core';
import { clampImageWidth } from '../image';
import { t } from '../messages';
import type { SkipCounter } from './skipped';
import type { ImageSpec } from './spec';

/**
 * Billeder ved import: en reference (sti i filen, data:-adresse eller http-adresse) bliver til et billede
 * i dokumentet. Relative stier hentes fra `resources`; http-adresser hentes aldrig, de nævnes i advarslen.
 * SVG renses, og et billede over 2 MB springes over.
 */

export interface ImageRef {
  readonly src: string;
  /** Størrelsen som brøkdel af billedets naturlige bredde (FreeMind SIZE), hvis angivet. */
  readonly fraction?: number;
}

export type ImageOutcome = { readonly image: ImageSpec } | { readonly problem: string };

/** En sti i en fil: fjerner ./ og URI-kodning; xap:-præfiks (XMind) fjernes. */
export function normalizePath(src: string): string {
  let path = src.trim().replace(/^xap:/i, '');
  try {
    path = decodeURI(path);
  } catch {
    // Ugyldig kodning: stien bruges som den er.
  }
  return path.replace(/^\.\//, '').replace(/\\/g, '/');
}

/** Indholdet af en reference: data:-adresser afkodes, andre stier hentes fra filerne. */
function contentOf(src: string, resources: ImportResources | undefined): Uint8Array | string {
  const data = /^data:([^;,]*)(;base64)?,(.*)$/is.exec(src);
  if (data) {
    if (!data[2]) return new TextEncoder().encode(decodeURIComponent(data[3] ?? ''));
    return base64ToBytes(data[3] ?? '') ?? t('image.unreadable', { src });
  }
  const path = normalizePath(src);
  const bytes = resources?.resolve(path) ?? null;
  return bytes ?? t('image.missing', { src: path });
}

/** Renser og tjekker bytes: kendt billedtype, SVG renset, og højst 2 MB. Giver typen eller et problem. */
function cleanImage(
  bytes: Uint8Array,
  src: string,
): { bytes: Uint8Array; mime: ImageMime } | string {
  const mime = sniffImageMime(bytes) as ImageMime | null;
  if (!mime) return t('image.unreadable', { src });
  if (mime !== 'image/svg+xml') return checkSize(bytes, mime, src);
  const report = sanitizeSvgReport(new TextDecoder().decode(bytes));
  return report
    ? checkSize(new TextEncoder().encode(report.svg), mime, src)
    : t('image.unreadable', { src });
}

function checkSize(bytes: Uint8Array, mime: ImageMime, src: string) {
  return bytes.length > MAX_IMAGE_BYTES ? t('image.tooLarge', { src }) : { bytes, mime };
}

/** Henter og klargør et billede fra en reference. Ikke-læselige og for store billeder giver et problem. */
export function imageFromRef(ref: ImageRef, resources: ImportResources | undefined): ImageOutcome {
  const src = ref.src.trim();
  if (/^https?:/i.test(src)) return { problem: t('image.remote', { src }) };
  const content = contentOf(src, resources);
  if (typeof content === 'string') return { problem: content };
  if (content.length === 0) return { problem: t('image.unreadable', { src }) };
  const clean = cleanImage(content, src);
  if (typeof clean === 'string') return { problem: clean };
  const size = imageDimensions(clean.bytes, clean.mime) ?? {
    width: DEFAULT_IMAGE_WIDTH,
    height: DEFAULT_IMAGE_WIDTH,
  };
  const { id, asset } = makeAsset(clean.bytes, clean.mime, size.width, size.height);
  const width = ref.fraction
    ? clampImageWidth(size.width * ref.fraction)
    : Math.min(size.width, DEFAULT_IMAGE_WIDTH);
  return { image: { id, asset, width } };
}

/** Det en import deler: tællingen af det der springes over, billedfiler og advarsler om billeder. */
export interface ImportCtx {
  readonly skipped: SkipCounter;
  readonly resources: ImportResources | undefined;
  readonly problems: string[];
}

/** Første billede på noden bruges; de øvrige tæller som udeladt. Problemer samles i advarslerne. */
export function pickImage(refs: readonly ImageRef[], ctx: ImportCtx): ImageSpec | null {
  const [first, ...rest] = refs;
  if (!first) return null;
  for (const _ of rest) ctx.skipped.add('image');
  const outcome = imageFromRef(first, ctx.resources);
  if ('problem' in outcome) {
    ctx.problems.push(outcome.problem);
    return null;
  }
  return outcome.image;
}
