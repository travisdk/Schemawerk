// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramDocument, DiagramType, JsonValue } from '@schemawerk/core';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import { createUmlActivityType } from '@schemawerk/diagram-uml-activity';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createUmlSequenceType } from '@schemawerk/diagram-uml-sequence';
import { createUmlStateType } from '@schemawerk/diagram-uml-state';
import { createUmlUseCaseType } from '@schemawerk/diagram-uml-usecase';
import { EXAMPLES, type Example } from './svg-examples';

/**
 * SVG-eksport af repræsentative eksempler for alle seks diagramtyper,
 * sammenlignet med gemte referencer i __svg__/. Referencerne er lavet før
 * ydelsesarbejdet i fase 2; en ændring her betyder, at tegningen (fx
 * linjeføringen) har flyttet sig, og skal begrundes.
 *
 * Opdatér bevidst med `pnpm vitest run apps/web/src/svg-references.test.ts -u`.
 */
const types: Record<string, DiagramType> = Object.fromEntries(
  [
    createMindMapType({}),
    createUmlClassType({}),
    createUmlUseCaseType({}),
    createUmlStateType({}),
    createUmlActivityType({}),
    createUmlSequenceType({}),
  ].map((type) => [type.id, type]),
);

/** Erstatter tilfældige id'er med faste (n1, n2 … / e1, e2 …), også hvor data henviser til dem. */
function stableIds(doc: DiagramDocument): DiagramDocument {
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
    id: 'reference',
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

function build(example: Example): DiagramDocument {
  const type = types[example.type];
  const importer = type?.textImports?.find((i) => i.id === example.importer);
  if (!type || !importer) throw new Error(`Mangler importør ${example.importer}`);
  const doc = stableIds(importer.import(example.text));
  const edited = example.edit ? example.edit(doc) : doc;
  return example.orthogonal
    ? { ...edited, styles: { ...edited.styles, '@document': { routing: 'orthogonal' } } }
    : edited;
}

describe('SVG-referencer', () => {
  for (const example of EXAMPLES) {
    it(example.name, async () => {
      const type = types[example.type];
      if (!type?.renderSvg) throw new Error('Typen kan ikke eksportere SVG');
      const doc = build(example);
      const svg = type.renderSvg(doc, type.layout(doc), { theme: 'light' });
      await expect(svg).toMatchFileSnapshot(`./__svg__/${example.name}.svg`);
    });
  }
});
