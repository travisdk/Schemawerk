// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Tabler-ikonerne (outline, MIT) indlæses først når de skal bruges: et Tabler-ikon i et åbent dokument, eller
 * når ikonvælgeren vises. Tegningerne ligger i én JSON-fil, som hentes lazy, så programmets opstart ikke påvirkes.
 * Navnene og kategorierne kommer fra den genererede `@schemawerk/icons/tabler-index`.
 */

export type TablerNode = readonly (readonly [string, Readonly<Record<string, string | number>>])[];

type Nodes = Readonly<Record<string, TablerNode>>;

let loaded: Nodes | null = null;
let pending: Promise<Nodes> | null = null;

/** Tegningerne for alle Tabler-ikoner; hentes første gang. */
function nodes(): Promise<Nodes> {
  pending ??= import('@tabler/icons/tabler-nodes-outline.json').then((m) => {
    loaded = (m.default ?? m) as unknown as Nodes;
    return loaded;
  });
  return pending;
}

/** Et ikon hvis det allerede er indlæst; ellers null. */
export function cachedTabler(name: string): TablerNode | null {
  return loaded?.[name] ?? null;
}

/** Tegningen for et Tabler-ikon; null hvis navnet ikke findes. */
export async function loadTabler(name: string): Promise<TablerNode | null> {
  return (await nodes())[name] ?? null;
}

/** Navn og kategori for de Tabler-ikoner ikonvælgeren kan vise (uden aliaser). */
export async function tablerIndex() {
  return (await import('@schemawerk/icons/tabler-index')).TABLER_ICONS;
}
