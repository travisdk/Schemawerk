// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeLanguage, DiagramDocument, GeneratedFile } from '@schemawerk/core';
import { documentToModel } from '@schemawerk/diagram-er';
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
