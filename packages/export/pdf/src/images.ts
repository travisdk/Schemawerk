// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { base64ToBytes } from './base64';
import type { AssetLoader } from './assets';
import { gifToPng, webpToPng } from './raster';
import type { SvgElement } from './svg-tree';

/** Et billede klar til PDF: PNG/JPEG som bytes, eller en SVG der tegnes som vektorer. */
export type PdfImage =
  | { readonly kind: 'raster'; readonly bytes: Uint8Array }
  | { readonly kind: 'svg'; readonly text: string };

async function decode(href: string, load: AssetLoader): Promise<PdfImage | null> {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(href);
  if (!match) return null;
  const [, mime, data = ''] = match;
  const bytes = base64ToBytes(data);
  if (mime === 'image/svg+xml') return { kind: 'svg', text: new TextDecoder().decode(bytes) };
  if (mime === 'image/png' || mime === 'image/jpeg') return { kind: 'raster', bytes };
  if (mime === 'image/gif') return { kind: 'raster', bytes: gifToPng(bytes) };
  if (mime === 'image/webp') return { kind: 'raster', bytes: await webpToPng(bytes, load) };
  return null;
}

function hrefsIn(element: SvgElement, found: Set<string>): Set<string> {
  if (element.name === 'image' && element.attrs.href) found.add(element.attrs.href);
  for (const child of element.children) hrefsIn(child, found);
  return found;
}

/** Afkoder alle billeder på siderne på forhånd (webp kræver et asynkront trin). */
export async function decodeImages(
  pages: readonly SvgElement[],
  load: AssetLoader,
): Promise<Map<string, PdfImage>> {
  const hrefs = new Set<string>();
  for (const page of pages) hrefsIn(page, hrefs);
  const images = new Map<string, PdfImage>();
  for (const href of hrefs) {
    const image = await decode(href, load);
    if (image) images.set(href, image);
  }
  return images;
}
