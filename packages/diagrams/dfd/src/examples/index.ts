// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramExample } from '@schemawerk/core';
import { DFD_TYPE_ID } from '../constants';
import { t } from '../messages';
import { buildExample, type ExampleSpec } from './build';
import { payroll } from './payroll';
import { webshop } from './webshop';

function example(
  id: 'payroll' | 'webshop',
  spec: (n: (da: string, en: string) => string) => ExampleSpec,
): DiagramExample {
  return {
    id: `${DFD_TYPE_ID}:${id}`,
    diagramType: DFD_TYPE_ID,
    title: () => t(`example.${id}.title`),
    description: () => t(`example.${id}.description`),
    content: {
      da: buildExample(spec((da) => da)),
      en: buildExample(spec((_da, en) => en)),
    },
  };
}

/** Dataflowdiagrammets indbyggede eksempler (bygges med typens egne kommandoer). */
export const dfdExamples: readonly DiagramExample[] = [
  example('payroll', payroll),
  example('webshop', webshop),
];
