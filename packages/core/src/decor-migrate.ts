// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { normalizeIcons } from './icons';
import { normalizeMarkers } from './markers';
import { isPlainObject } from './validation';

/** Renser ikon- og markørfelterne på ét element; andre felter røres ikke (migrering til version 4). */
export function cleanDecor(node: unknown): unknown {
  if (!isPlainObject(node) || !isPlainObject(node.data)) return node;
  const { icons, markers } = node.data;
  if (icons === undefined && markers === undefined) return node;
  const data = { ...node.data };
  if (icons !== undefined) data.icons = normalizeIcons(icons);
  if (markers !== undefined) data.markers = normalizeMarkers(markers);
  return { ...node, data };
}
