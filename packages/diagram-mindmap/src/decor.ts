// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  normalizeIcons,
  normalizeMarkers,
  parseIcon,
  type DiagramDocument,
  type DiagramNode,
} from '@schemawerk/core';

/**
 * Ikoner og markører foran et emnes tekst. Ikoner er først (i deres rækkefølge), derefter markørerne.
 * Alt i en række på samme højde, så layoutet kan regne størrelsen ud fra samme tal som tegningen.
 */

export { markerGlyphs, MARKER_COLORS, type Glyph } from '@schemawerk/core';

export const DECOR_SIZE = 16;
export const DECOR_GAP = 4;
/** Afstanden mellem ikonrækken og teksten. */
export const DECOR_TEXT_GAP = 6;

export type DecorItem =
  | { readonly kind: 'icon'; readonly ref: string; readonly name: string | null }
  | { readonly kind: 'marker'; readonly id: string };

export function decorItems(node: DiagramNode | undefined): DecorItem[] {
  if (!node) return [];
  const icons = normalizeIcons(node.data.icons).map((ref): DecorItem => {
    const icon = parseIcon(ref);
    return { kind: 'icon', ref, name: icon && icon.kind !== 'emoji' ? icon.name : null };
  });
  const markers = normalizeMarkers(node.data.markers).map((id): DecorItem => ({
    kind: 'marker',
    id,
  }));
  return [...icons, ...markers];
}

/** Bredden af ikonrækken (0 når der ingen ikoner eller markører er). */
export function decorWidth(items: readonly DecorItem[]): number {
  return items.length === 0 ? 0 : items.length * DECOR_SIZE + (items.length - 1) * DECOR_GAP;
}

export function decorItemsOf(doc: DiagramDocument, id: string): DecorItem[] {
  return decorItems(doc.nodes.find((n) => n.id === id));
}
