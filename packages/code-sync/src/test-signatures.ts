// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeLanguage, DiagramDocument, GeneratedFile } from '@schemawerk/core';
import {
  documentToModel,
  formatIndex,
  splitIndexes,
  type EntityIndex,
} from '@schemawerk/diagram-er';
import { createCodeImportService } from './service';
import { nodeWasm } from './test-utils';

/**
 * Hjælpere til round trip-testene: et diagram reduceres til det indhold der skal bevares (uden
 * id'er, rækkefølge og placering), og genereret kode importeres igen med kodeimporten.
 */

/** Klassediagrammets indhold. Ikke-rettede associationer sorteres i endepunkterne (med labels). */
export function classSignature(doc: DiagramDocument, options: { ignoreNamespace: boolean }) {
  const name = (id: string) => doc.nodes.find((n) => n.id === id)?.text ?? id;
  const nodes = doc.nodes
    .filter((n) => n.type === 'uml.class')
    .map((n) => ({
      name: n.text,
      stereotype: n.data.stereotype ?? null,
      attributes: n.data.attributes ?? [],
      operations: n.data.operations ?? [],
      namespace: options.ignoreNamespace ? null : (n.data.namespace ?? null),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const edges = doc.edges
    .map((e) => {
      const s = name(e.source);
      const t = name(e.target);
      let sourceLabel = e.data.sourceLabel ?? null;
      let targetLabel = e.data.targetLabel ?? null;
      let [from, to] = [s, t];
      if (e.type === 'uml.association' && s > t) {
        [from, to] = [t, s];
        [sourceLabel, targetLabel] = [targetLabel, sourceLabel];
      }
      return { type: e.type, from, to, label: e.data.label ?? null, sourceLabel, targetLabel };
    })
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return { nodes, edges };
}

/** ER-modellens indhold: entiteter med kolonner, og relationer med kardinaliteter og fremmednøgler. */
export function erSignature(doc: DiagramDocument) {
  const model = documentToModel(doc);
  return {
    entities: model.entities
      .map((e) => ({
        name: e.name,
        attributes: e.attributes.map((a) => ({
          name: a.name,
          type: a.type,
          pk: a.pk,
          nullable: a.nullable,
          unique: a.unique,
          default: a.default,
        })),
        indexes: (e.indexes ?? []).map(formatIndex).sort(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    relations: model.relations
      .map((r) => ({
        source: r.source,
        target: r.target,
        sourceCardinality: r.sourceCardinality,
        targetCardinality: r.targetCardinality,
        identifying: r.identifying,
        columns: r.foreignKey?.columns ?? [],
        references: r.foreignKey?.references ?? [],
        onDelete: r.onDelete ?? null,
      }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  };
}

/** Importerer genereret kode igen med kodeimporten for det sprog der blev genereret. */
export async function reimport(
  files: readonly GeneratedFile[],
  language: CodeLanguage,
  target: 'class' | 'er',
) {
  const importer = createCodeImportService(nodeWasm);
  return importer.import(
    files.map((f) => ({ path: f.path, text: f.text })),
    { languages: [language], includePrivate: true, target },
  );
}

/**
 * SQL Server lægger selv `WHERE [Kolonne] IS NOT NULL` på unikke indekser over valgfrie kolonner. Det står i
 * ModelSnapshot, men kan ikke ses i koden; sammenligningen ser bort fra det og bruger UQ-mærket i stedet.
 */
const withoutAutomaticFilter = (i: EntityIndex): EntityIndex =>
  i.unique && i.columns.length === 1 && i.filter === `[${i.columns[0]}] IS NOT NULL`
    ? { ...i, filter: null }
    : i;

/** Det to ER-modeller skal have ens: tabeller, kolonnenavne, nøgler, nullable, indekser og relationer. */
function structureOf(doc: DiagramDocument) {
  const m = documentToModel(doc);
  const tables = Object.fromEntries(
    m.entities
      .map((e) => {
        const split = splitIndexes(e.attributes, (e.indexes ?? []).map(withoutAutomaticFilter));
        const columns = split.attributes.map(
          (x) =>
            `${x.name.toLowerCase()}${x.pk ? '*' : ''}${x.nullable ? '?' : ''}${x.unique ? '!' : ''}`,
        );
        const indexes = split.indexes.map(
          (i) =>
            `${i.unique ? 'UQ' : 'IX'}(${i.columns.join(',')})${i.filter ? ` ${i.filter}` : ''}`,
        );
        return [
          e.name.toLowerCase(),
          { columns: columns.sort(), indexes: indexes.sort() },
        ] as const;
      })
      .sort(([x], [y]) => x.localeCompare(y)),
  );
  const relations = m.relations
    .map(
      (r) => `${r.source}->${r.target}(${r.foreignKey?.columns.join(',')}) ${r.targetCardinality}`,
    )
    .sort();
  return { tables, relations };
}

/** Forskelle mellem to dokumenter (typenavne, kolonnernes rækkefølge og standard-OnDelete ignoreres). */
export function sameStructure(a: DiagramDocument, b: DiagramDocument): string[] {
  const [x, y] = [structureOf(a), structureOf(b)];
  const out: string[] = [];
  const names = new Set([...Object.keys(x.tables), ...Object.keys(y.tables)]);
  for (const name of [...names].sort()) {
    const [l, r] = [x.tables[name], y.tables[name]];
    if (JSON.stringify(l) !== JSON.stringify(r))
      out.push(`${name}: ${JSON.stringify(l)} != ${JSON.stringify(r)}`);
  }
  if (JSON.stringify(x.relations) !== JSON.stringify(y.relations))
    out.push(`relations: ${x.relations} != ${y.relations}`);
  return out;
}
