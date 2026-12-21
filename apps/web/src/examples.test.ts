// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createFlowchartType, flowchartExamples } from '@schemawerk/diagram-flowchart';
import { createFreeformType, freeformExamples } from '@schemawerk/diagram-freeform';
import { describe, expect, it } from 'vitest';
import {
  createExampleRegistry,
  createRegistry,
  exampleDocument,
  importResult,
  parseDocument,
  serializeDocument,
  type DiagramType,
  type NodeLayout,
} from '@schemawerk/core';
import { createErType, erExamples } from '@schemawerk/diagram-er';
import { createMindMapType, mindMapExamples } from '@schemawerk/diagram-mindmap';
import { activityExamples, createUmlActivityType } from '@schemawerk/diagram-uml-activity';
import { classExamples, createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createUmlSequenceType, sequenceExamples } from '@schemawerk/diagram-uml-sequence';
import { createUmlStateType, stateExamples } from '@schemawerk/diagram-uml-state';
import { createUmlUseCaseType, useCaseExamples } from '@schemawerk/diagram-uml-usecase';
import { codeExamples } from './code-shop';

/**
 * Alle indbyggede eksempler på begge sprog: de indlæses, validerer, lægges
 * ud uden at elementer overlapper, kan eksporteres til SVG og til hvert
 * tekstformat typen kan læse igen, og en import af den tekst giver samme
 * tekst tilbage (intet går tabt). PNG laves i browseren og testes i e2e.
 */
const types: DiagramType[] = [
  createMindMapType({}),
  createUmlClassType({}),
  createUmlUseCaseType({}),
  createUmlStateType({}),
  createUmlActivityType({}),
  createUmlSequenceType({}),
  createErType({}),
  createFlowchartType({}),
  createFreeformType({}),
];
const registry = createRegistry(types);
const examples = createExampleRegistry([
  ...mindMapExamples,
  ...classExamples,
  ...useCaseExamples,
  ...stateExamples,
  ...activityExamples,
  ...sequenceExamples,
  ...codeExamples,
  ...erExamples,
  ...flowchartExamples,
  ...freeformExamples,
]);

/** Overlapper to rektangler, uden at det ene ligger helt inde i det andet (rammer)? */
function overlaps(a: NodeLayout, b: NodeLayout): boolean {
  const inside = (x: NodeLayout, y: NodeLayout) =>
    x.x >= y.x && x.y >= y.y && x.x + x.width <= y.x + y.width && x.y + x.height <= y.y + y.height;
  const crossing =
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  return crossing && !inside(a, b) && !inside(b, a);
}

describe('indbyggede eksempler', () => {
  it("mindst to eksempler pr. diagramtype, med unikke id'er", () => {
    for (const type of types) expect(examples.forType(type.id).length).toBeGreaterThanOrEqual(2);
  });

  for (const example of examples.examples)
    for (const locale of ['en', 'da'])
      describe(`${example.id} (${locale})`, () => {
        const type = registry.get(example.diagramType) as DiagramType;
        const doc = exampleDocument(example, locale);

        it('indlæses og validerer uden fejl eller advarsler', () => {
          const parsed = parseDocument(serializeDocument(doc), { registry });
          expect(parsed.ok).toBe(true);
          expect(type.validate(doc)).toEqual([]);
          expect(doc.metadata.title).not.toBe('');
        });

        it('lægges ud uden overlap og eksporteres til SVG i lyst og mørkt tema', () => {
          const layout = type.layout(doc);
          const nodes = [...layout.nodes.values()].filter((n) => !n.passThrough);
          for (const a of nodes)
            for (const b of nodes)
              if (a !== b) expect(overlaps(a, b), `${a.id}/${b.id}`).toBe(false);
          for (const theme of ['light', 'dark'] as const) {
            const svg = type.renderSvg?.(doc, layout, { theme }) ?? '';
            expect(svg).toMatch(/^<svg [^>]*>[\s\S]*<\/svg>\n$/);
            expect(svg.match(/data-node=/g)?.length).toBe(
              [...layout.nodes.values()].filter((n) => svg.includes(`data-node="${n.id}"`)).length,
            );
          }
        });

        for (const exporter of type.textExports ?? []) {
          const importer = type.textImports?.find((i) => i.extensions.includes(exporter.extension));
          if (!importer) continue;
          it(`${exporter.label}: eksport, import og eksport igen giver samme tekst`, () => {
            const text = exporter.export(doc);
            const back = importResult(importer.import(text)).document;
            expect(exporter.export(back)).toBe(text);
          });
        }
      });
});
