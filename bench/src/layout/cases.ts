// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramExample, DiagramType } from '@schemawerk/core';
import { createCodeImportService } from '@schemawerk/code-sync';
import { documentRouting } from '@schemawerk/diagram-common';
import { createFlowchartType, flowchartExamples } from '@schemawerk/diagram-flowchart';
import { createFreeformType, freeformExamples } from '@schemawerk/diagram-freeform';
import { createErType, erExamples } from '@schemawerk/diagram-er';
import { activityExamples, createUmlActivityType } from '@schemawerk/diagram-uml-activity';
import { classExamples, createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createUmlStateType, stateExamples } from '@schemawerk/diagram-uml-state';
import { createUmlUseCaseType, useCaseExamples } from '@schemawerk/diagram-uml-usecase';
// Prøveprojekterne og wasm-indlæseren er interne i kodepakken (ikke offentligt API).
import {
  ESHOP_ROOT,
  GIG_ROOT,
  hasSample,
  readProjects,
  SAMPLES,
  readCSharp,
} from '../../../packages/code-sync/src/sample-files';
import { nodeWasm } from '../../../packages/code-sync/src/test-utils';
import { arrangedClassDiagram } from '../arranged';

/** Diagrammerne layoutkvaliteten måles på: prøveprojekter, de indbyggede eksempler og syntetiske. */

export interface LayoutCase {
  readonly name: string;
  readonly group: 'projekt' | 'eksempel' | 'syntetisk';
  readonly type: DiagramType;
  readonly doc: DiagramDocument;
}

export const TYPES = {
  'uml-class': createUmlClassType({}),
  er: createErType({}),
  'uml-state': createUmlStateType({}),
  'uml-activity': createUmlActivityType({}),
  'uml-usecase': createUmlUseCaseType({}),
  flowchart: createFlowchartType({}),
  freeform: createFreeformType({}),
} as const;

const typeOf = (id: string): DiagramType => {
  const type = (TYPES as Record<string, DiagramType>)[id];
  if (!type) throw new Error(`Ukendt type ${id}`);
  return type;
};

/** Samme dokument med lige linjer og med rette vinkler. */
export function withRouting(doc: DiagramDocument, routing: 'straight' | 'orthogonal') {
  return { ...doc, styles: { ...doc.styles, '@document': { routing } } };
}

/** Dokumentets egen linjeføring (også den automatiske). */
export const routingOf = (doc: DiagramDocument) => documentRouting(doc);

export function exampleCases(): LayoutCase[] {
  const all: readonly DiagramExample[] = [
    ...classExamples,
    ...erExamples,
    ...stateExamples,
    ...activityExamples,
    ...useCaseExamples,
    ...flowchartExamples,
    ...freeformExamples,
  ];
  return all.map((example) => ({
    name: example.id,
    group: 'eksempel',
    type: typeOf(example.diagramType),
    doc: example.content.en as DiagramDocument,
  }));
}

export function syntheticCases(sizes: readonly number[] = [25, 100, 400]): LayoutCase[] {
  const type = TYPES['uml-class'];
  return sizes.map((count) => ({
    name: `syntetisk ${count} klasser`,
    group: 'syntetisk',
    type,
    doc: arrangedClassDiagram(type, count),
  }));
}

const service = createCodeImportService(nodeWasm);

async function imported(
  name: string,
  files: ReturnType<typeof readProjects>,
): Promise<LayoutCase[]> {
  const base = { languages: ['csharp'] as const, includePrivate: false };
  const classes = await service.import(files, { ...base, target: 'class' });
  const hidden = await service.import(files, { ...base, target: 'class', hideBases: true });
  const er = await service.import(files, { ...base, target: 'er', efSource: 'context' });
  return [
    { name: `${name} klasser`, group: 'projekt', type: TYPES['uml-class'], doc: classes.document },
    {
      name: `${name} klasser, skjulte baser`,
      group: 'projekt',
      type: TYPES['uml-class'],
      doc: hidden.document,
    },
    { name: `${name} ER`, group: 'projekt', type: TYPES.er, doc: er.document },
  ];
}

/** GigBooking og eShops Ordering-del, hvis de findes (de læses kun). */
export async function projectCases(): Promise<LayoutCase[]> {
  const out: LayoutCase[] = [];
  if (hasSample(GIG_ROOT)) out.push(...(await imported('GigBooking', readProjects(GIG_ROOT))));
  if (hasSample(ESHOP_ROOT))
    out.push(
      ...(await imported(
        'eShop Ordering',
        readCSharp(SAMPLES.Ordering.root, SAMPLES.Ordering.dirs),
      )),
    );
  return out;
}

export const exampleAndSyntheticCases = () => [...exampleCases(), ...syntheticCases()];
