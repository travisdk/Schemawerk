// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { importResult, type DiagramType } from './diagram-type';
import type { SourceFile } from './code';
import { getLocale } from './i18n';
import { createId } from './ids';
import type { DiagramDocument, JsonValue } from './model';
import { parseDocument } from './serialization';

/**
 * Indbyggede eksempeldiagrammer. Hver diagramtypepakke leverer sine egne
 * som .swerk-indhold i koden (ét pr. sprog), og appen samler dem i en
 * `ExampleRegistry` ved siden af typeregisteret; DiagramType kender ikke til
 * dem.
 */
export interface DiagramExample {
  readonly id: string;
  readonly diagramType: string;
  /** Navn og kort beskrivelse i brugerens sprog. */
  title(): string;
  description(): string;
  /** .swerk-indholdet pr. sprog ("en", "da"); engelsk bruges, hvis sproget mangler. */
  readonly content: Readonly<Record<string, unknown>>;
  /** En senere udgave af den kode, eksemplet er læst fra, så «Opdater fra kode» kan prøves uden egen kode. */
  readonly updateFiles?: readonly SourceFile[];
}

export interface ExampleRegistry {
  readonly examples: readonly DiagramExample[];
  get(id: string): DiagramExample | undefined;
  /** Eksemplerne for en diagramtype, i den rækkefølge pakken leverer dem. */
  forType(diagramType: string): readonly DiagramExample[];
}

export function createExampleRegistry(examples: readonly DiagramExample[]): ExampleRegistry {
  const ids = new Set<string>();
  for (const example of examples) {
    if (ids.has(example.id)) throw new Error(`Duplicate example id: ${example.id}`);
    ids.add(example.id);
  }
  return {
    examples,
    get: (id) => examples.find((e) => e.id === id),
    forType: (type) => examples.filter((e) => e.diagramType === type),
  };
}

/**
 * Eksemplet som et nyt dokument i det givne sprog: eget id og nye
 * tidsstempler, så det aldrig er selve eksemplet, brugeren gemmer over.
 */
export function exampleDocument(
  example: DiagramExample,
  locale: string,
  now = new Date().toISOString(),
): DiagramDocument {
  const language = locale.split(/[-_]/)[0] ?? 'en';
  const content = example.content[language] ?? example.content.en;
  const parsed = parseDocument(JSON.stringify(content));
  if (!parsed.ok) throw new Error(`Invalid example ${example.id}: ${parsed.errors[0]?.message}`);
  const doc = parsed.document;
  return {
    ...doc,
    id: createId('doc'),
    metadata: { ...doc.metadata, createdAt: now, modifiedAt: now },
  };
}

/**
 * Erstatter id'er med faste og læsbare (n1, n2 … / e1, e2 …), også hvor
 * data henviser til dem. Bruges når eksempler genereres, så indholdet er
 * stabilt fra gang til gang.
 */
export function withStableIds(doc: DiagramDocument, documentId: string): DiagramDocument {
  const ids = new Map<string, string>();
  doc.nodes.forEach((n, i) => ids.set(n.id, `n${i + 1}`));
  doc.edges.forEach((e, i) => ids.set(e.id, `e${i + 1}`));
  const remap = (value: JsonValue): JsonValue => {
    if (typeof value === 'string') return ids.get(value) ?? value;
    if (Array.isArray(value)) return value.map(remap);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v)]));
    return value;
  };
  const id = (old: string) => ids.get(old) ?? old;
  return {
    ...doc,
    id: documentId,
    nodes: doc.nodes.map((n) => ({ ...n, id: id(n.id), data: remap(n.data) as typeof n.data })),
    edges: doc.edges.map((e) => ({
      ...e,
      id: id(e.id),
      source: id(e.source),
      target: id(e.target),
      data: remap(e.data) as typeof e.data,
    })),
    styles: Object.fromEntries(
      Object.entries(doc.styles).map(([k, v]) => [id(k), remap(v) as typeof v]),
    ),
  };
}

/** Tidsstemplet i genererede eksempler (de får nye stempler, når de åbnes). */
export const EXAMPLE_TIMESTAMP = '2026-01-01T00:00:00.000Z';

/**
 * Bygger et eksempeldokument ud fra en tekstkilde med typens egen importør
 * (som også arrangerer det): faste id'er, titel og tidsstempler. Bruges når
 * eksemplernes .swerk-indhold genereres og kontrolleres.
 */
export function buildExampleDocument(
  type: Pick<DiagramType, 'textImports'>,
  source: {
    readonly id: string;
    readonly importer: string;
    readonly text: string;
    readonly styles?: DiagramDocument['styles'];
  },
  title: string,
): DiagramDocument {
  const importer = type.textImports?.find((i) => i.id === source.importer);
  if (!importer) throw new Error(`Unknown importer ${source.importer}`);
  const { document } = importResult(importer.import(source.text));
  const metadata = { title, createdAt: EXAMPLE_TIMESTAMP, modifiedAt: EXAMPLE_TIMESTAMP };
  const styles = { ...document.styles, ...source.styles };
  return withStableIds({ ...document, metadata, styles }, `example-${source.id}`);
}

/** En tekst pr. sprog ("en", "da"). */
export type Localized = Readonly<Record<string, string>>;

/** Kilden til et eksempel: navn, beskrivelse og diagrammet som tekst pr. sprog. */
export interface ExampleSource {
  readonly id: string;
  /** Typens importør, der læser `text` (fx "mermaid-er"). */
  readonly importer: string;
  readonly title: Localized;
  readonly description: Localized;
  readonly text: Localized;
  /** Stilarter der lægges oven på det importerede (fx rette vinkler for hele diagrammet). */
  readonly styles?: DiagramDocument['styles'];
}

/** Teksten i brugerens sprog (engelsk, hvis sproget mangler). */
export function localized(texts: Localized, locale = getLocale()): string {
  const language = locale.split(/[-_]/)[0] ?? 'en';
  return texts[language] ?? texts.en ?? '';
}

/** Eksemplerne for en diagramtype: kilderne og deres genererede .swerk-indhold. */
export function defineExamples(
  diagramType: string,
  sources: readonly ExampleSource[],
  content: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
): DiagramExample[] {
  return sources.map((source) => ({
    id: `${diagramType}:${source.id}`,
    diagramType,
    title: () => localized(source.title),
    description: () => localized(source.description),
    content: content[source.id] ?? {},
  }));
}
