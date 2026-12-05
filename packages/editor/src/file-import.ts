// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { TextImport } from '@schemawerk/core';

/** Endelsen (uden punkt, små bogstaver) på et filnavn. */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}

/** Alle endelser der kan importeres, uden dubletter. */
export function importableExtensions(importers: readonly TextImport[]): string[] {
  return [...new Set(importers.flatMap((i) => i.extensions.map((e) => e.toLowerCase())))];
}

/**
 * Importørerne der kan læse en fil med endelsen. Samme format (id) i flere diagramtyper tæller én gang,
 * fordi importøren så er den samme.
 */
export function candidatesFor(importers: readonly TextImport[], extension: string): TextImport[] {
  const seen = new Set<string>();
  const result: TextImport[] = [];
  for (const importer of importers) {
    if (!importer.extensions.some((e) => e.toLowerCase() === extension)) continue;
    if (seen.has(importer.id)) continue;
    seen.add(importer.id);
    result.push(importer);
  }
  return result;
}

export type TextChoice =
  | { readonly kind: 'one'; readonly importer: TextImport }
  | { readonly kind: 'choose'; readonly candidates: readonly TextImport[] };

/**
 * Vælger importør til tekst fra en fil. Er der kun én kandidat, eller præcis én kandidat genkender teksten,
 * bruges den. Ellers skal brugeren vælge mellem kandidaterne.
 */
export function chooseTextImporter(
  candidates: readonly TextImport[],
  text: string,
): TextChoice | null {
  const recognised = candidates.filter((c) => c.detect?.(text) === true);
  const only = candidates.length === 1 ? candidates[0] : recognised[0];
  if (only && (candidates.length === 1 || recognised.length === 1)) {
    return { kind: 'one', importer: only };
  }
  return candidates.length === 0 ? null : { kind: 'choose', candidates };
}
