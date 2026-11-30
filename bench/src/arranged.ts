// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramType } from '@schemawerk/core';
import { classDiagram } from './synthetic';

/**
 * Et syntetisk klassediagram, der er kørt gennem typens «Arrangér» (lag efter
 * relationerne), som et importeret diagram er. Det er det tunge tilfælde for
 * linjeføringen: brede lag og mange lange relationer.
 */
export function arrangedClassDiagram(
  type: DiagramType,
  count: number,
  orthogonal = false,
): DiagramDocument {
  const doc = classDiagram(count, orthogonal) as unknown as DiagramDocument;
  const arrange = type.actions?.find((a) => a.id === 'arrange');
  const effect = arrange?.run({ doc, layout: type.layout(doc), selection: null });
  if (!effect?.command) throw new Error('Arrangér gav ingen ændring');
  return effect.command.apply(doc).doc;
}
