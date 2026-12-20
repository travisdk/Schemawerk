// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { iconMarkup, parseIcon } from '@schemawerk/core';
import { loadLucide } from './lucide-library';
import { loadTabler } from './tabler-library';

/** Henter de ikoner de angivne ikon-strenge peger på (begge sæt; ukendte springes over). */
export async function preloadIcons(refs: readonly string[]): Promise<void> {
  await Promise.all(refs.map((ref) => loadIcon(ref)));
}

/** SVG-indhold pr. ikon-streng (`lucide:navn`, `tabler:navn`), til eksport af vektorer. Ukendte udelades. */
export async function iconMarkupFor(refs: readonly string[]): Promise<Map<string, string>> {
  const markup = new Map<string, string>();
  await Promise.all(
    refs.map(async (ref) => {
      const node = await loadIcon(ref);
      if (node) markup.set(ref, iconMarkup(node));
    }),
  );
  return markup;
}

/** Tegningen for ét ikon-streng, eller null (emoji, ukendt navn eller ugyldig streng). */
async function loadIcon(
  ref: string,
): Promise<readonly (readonly [string, Readonly<Record<string, string | number>>])[] | null> {
  const icon = parseIcon(ref);
  if (icon?.kind === 'lucide') return (await loadLucide(icon.name))?.__iconData.node ?? null;
  if (icon?.kind === 'tabler') return loadTabler(icon.name);
  return null;
}
