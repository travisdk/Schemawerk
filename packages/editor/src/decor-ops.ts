// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  addIconsCommand,
  clearDecorCommand,
  clearIconsCommand,
  clearMarkerCategoryCommand,
  nextMarkerId,
  setMarkerCommand,
  type Command,
  type DiagramDocument,
  type MarkerCategory,
  normalizeMarkers,
} from '@schemawerk/core';

/** En ændring af ikoner og markører på de markerede elementer. */
export type DecorOp =
  | { readonly kind: 'marker'; readonly markerId: string }
  | { readonly kind: 'cycle'; readonly category: MarkerCategory }
  | { readonly kind: 'clearCategory'; readonly category: MarkerCategory }
  | { readonly kind: 'icons'; readonly refs: readonly string[] }
  | { readonly kind: 'clearIcons' }
  | { readonly kind: 'clearAll' };

/**
 * Kommandoen for en ændring på ids. Ved "cycle" tages værdien fra det første markerede element, og den
 * næste værdi i kategorien sættes på alle. Null hvis intet ændrer sig.
 */
export function decorCommandFor(
  doc: DiagramDocument,
  ids: readonly string[],
  op: DecorOp,
): Command | null {
  switch (op.kind) {
    case 'marker':
      return setMarkerCommand(doc, ids, op.markerId);
    case 'cycle': {
      const first = doc.nodes.find((n) => n.id === ids[0]);
      const current = normalizeMarkers(first?.data.markers).find((m) =>
        m.startsWith(`${op.category}:`),
      );
      return setMarkerCommand(doc, ids, nextMarkerId(op.category, current ?? null));
    }
    case 'clearCategory':
      return clearMarkerCategoryCommand(doc, ids, op.category);
    case 'icons':
      return addIconsCommand(doc, ids, op.refs);
    case 'clearIcons':
      return clearIconsCommand(doc, ids);
    case 'clearAll':
      return clearDecorCommand(doc, ids);
  }
}
