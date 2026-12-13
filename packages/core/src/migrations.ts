// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cleanDecor } from './decor-migrate';
import { isPlainObject } from './validation';

export const FILE_FORMAT = 'schemawerk';

export type RawDocument = Record<string, unknown>;

/**
 * Migreringer fra version n til n + 1. Version 0 er det tidlige prototypeformat
 * uden "styles" og uden "data" på noder og kanter.
 */
export const migrations: Readonly<Record<number, (raw: RawDocument) => RawDocument>> = {
  0: (raw) => ({
    ...raw,
    schemaVersion: 1,
    styles: isPlainObject(raw.styles) ? raw.styles : {},
    nodes: Array.isArray(raw.nodes)
      ? raw.nodes.map((n: unknown) => (isPlainObject(n) ? { data: {}, ...n } : n))
      : raw.nodes,
    edges: Array.isArray(raw.edges)
      ? raw.edges.map((e: unknown) => (isPlainObject(e) ? { data: {}, ...e } : e))
      : raw.edges,
  }),
  // Omdøbningen: format-feltet skifter fra det gamle produktnavn til schemawerk.
  1: (raw) => ({ ...raw, schemaVersion: 2, format: FILE_FORMAT }),
  // Version 3 tilføjer billeder (assets); eksisterende filer har ingen, og får et tomt sæt.
  2: (raw) => ({ ...raw, schemaVersion: 3 }),
  // Version 4 tilføjer ikoner og markører på elementer (data.icons, data.markers). Felterne renses
  // her, så ukendte eller ugyldige værdier fra nyere versioner ikke flyder med ind i editoren.
  3: (raw) => ({
    ...raw,
    schemaVersion: 4,
    nodes: Array.isArray(raw.nodes) ? raw.nodes.map(cleanDecor) : raw.nodes,
  }),
  // Version 5 tilføjer sektionen `hidden` (skjulte elementer). Eksisterende filer har ingen.
  4: (raw) => ({ ...raw, schemaVersion: 5 }),
};
