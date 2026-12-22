// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { exampleDocument, type DiagramDocument, type DiagramType } from '@schemawerk/core';
import { createErType, erExamples } from '@schemawerk/diagram-er';
import { activityExamples, createUmlActivityType } from '@schemawerk/diagram-uml-activity';
import { classExamples, createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createUmlStateType, stateExamples } from '@schemawerk/diagram-uml-state';
import { createUmlUseCaseType, useCaseExamples } from '@schemawerk/diagram-uml-usecase';
import { labelProblems } from '@schemawerk/diagram-common';
import { build, EXAMPLES, types as referenceTypes } from './references/examples';

/** Ingen relationstekst må dække elementer, linjer, ender eller andre tekster i eksemplerne. */
function problemsIn(type: DiagramType, doc: DiagramDocument): string[] {
  const layout = type.layout(doc);
  // Rammer (baner, systemgrænser, sammensatte tilstande) ligger bag og må indeholde tekster.
  const solid = [...layout.nodes.values()].filter((n) => !n.passThrough);
  return labelProblems(layout.edges.values(), solid);
}

const builtIn = [
  [createUmlClassType({}), classExamples],
  [createErType({}), erExamples],
  [createUmlStateType({}), stateExamples],
  [createUmlActivityType({}), activityExamples],
  [createUmlUseCaseType({}), useCaseExamples],
] as const;

describe('relationstekster i eksemplerne', () => {
  for (const [type, examples] of builtIn)
    for (const example of examples)
      for (const locale of ['da', 'en'])
        it(`${type.id} ${example.id} (${locale})`, () => {
          expect(problemsIn(type, exampleDocument(example, locale))).toEqual([]);
        });

  for (const example of EXAMPLES.filter((e) => !/mind|sequence/.test(e.type)))
    it(example.name, () => {
      const type = referenceTypes[example.type];
      if (!type) throw new Error('ukendt type');
      expect(problemsIn(type, build(example))).toEqual([]);
    });
});
