// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { patchNodes, type DataPatch } from './commands';
import type { Command } from './commands';
import type { DiagramDocument } from './model';
import { normalizeIcons } from './icons';
import type { MARKER_CATEGORIES } from './markers';
import { normalizeMarkers, withMarker } from './markers';
import { t } from './messages';

/**
 * Ændringer af ikoner og markører på elementer. Alle går i én kommando (ét undo-trin), også når flere
 * elementer er valgt. `update` får den nuværende liste og returnerer den nye; null hvis intet ændrer sig.
 */
export function decorCommand(
  doc: DiagramDocument,
  ids: readonly string[],
  field: 'icons' | 'markers',
  update: (current: readonly string[]) => string[],
  label: string,
): Command | null {
  const normalize = field === 'icons' ? normalizeIcons : normalizeMarkers;
  const patches = new Map<string, DataPatch>();
  for (const id of ids) {
    const node = doc.nodes.find((n) => n.id === id);
    if (!node) continue;
    const current = normalize(node.data[field]);
    const next = update(current);
    if (next.length === current.length && next.every((v, i) => v === current[i])) continue;
    patches.set(id, { [field]: next.length > 0 ? next : undefined });
  }
  return patches.size > 0 ? patchNodes(patches, label) : null;
}

/** Sætter markøren på elementerne (og fjerner den ældre markør i samme kategori). */
export function setMarkerCommand(
  doc: DiagramDocument,
  ids: readonly string[],
  markerId: string,
  label = t('decor.command.marker'),
): Command | null {
  return decorCommand(doc, ids, 'markers', (m) => withMarker(m, markerId), label);
}

/** Fjerner markøren i en kategori fra elementerne. */
export function clearMarkerCategoryCommand(
  doc: DiagramDocument,
  ids: readonly string[],
  category: keyof typeof MARKER_CATEGORIES,
  label = t('decor.command.marker'),
): Command | null {
  return decorCommand(
    doc,
    ids,
    'markers',
    (m) => m.filter((x) => !x.startsWith(`${category}:`)),
    label,
  );
}

/** Tilføjer ikoner (i den givne rækkefølge, til sidst) på elementerne. */
export function addIconsCommand(
  doc: DiagramDocument,
  ids: readonly string[],
  refs: readonly string[],
  label = t('decor.command.icon'),
): Command | null {
  return decorCommand(doc, ids, 'icons', (icons) => normalizeIcons([...icons, ...refs]), label);
}

/** Fjerner alle ikoner fra elementerne. */
export function clearIconsCommand(
  doc: DiagramDocument,
  ids: readonly string[],
  label = t('decor.command.icon'),
): Command | null {
  return decorCommand(doc, ids, 'icons', () => [], label);
}

/** Fjerner alle ikoner og markører fra elementerne (én kommando). */
export function clearDecorCommand(doc: DiagramDocument, ids: readonly string[]): Command | null {
  const patches = new Map<string, DataPatch>();
  for (const id of ids) {
    const node = doc.nodes.find((n) => n.id === id);
    if (!node || (node.data.icons === undefined && node.data.markers === undefined)) continue;
    patches.set(id, { icons: undefined, markers: undefined });
  }
  return patches.size > 0 ? patchNodes(patches, t('decor.command.clear')) : null;
}
