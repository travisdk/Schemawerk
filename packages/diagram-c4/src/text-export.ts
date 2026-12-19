// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Eksport til C4-PlantUML og Mermaid C4, samt de advarsler det format ikke kan vise.
import type { DiagramDocument } from '@schemawerk/core';
import { PERSON_ICON, PERSON } from './constants';
import { isLegendOn } from './legend';
import { descriptionOf, iconOf, isBoundary, isElement, shapeOf } from './model';
import { macroLines } from './macro-write';
import { diagramOf, levelOfDiagram } from './text-model';
import { t } from './messages';

const LEVEL_MERMAID: Readonly<Record<string, string>> = {
  C4_Context: 'C4Context',
  C4_Container: 'C4Container',
  C4_Component: 'C4Component',
};

/** Det der ikke står i formatet: ikoner, farver, former, linjer uden pil og flerlinjede beskrivelser. */
export function exportNotes(doc: DiagramDocument, legendLost: boolean): string[] {
  const nodes = doc.nodes.filter((n) => isElement(n) || isBoundary(n));
  const notes: string[] = [];
  if (
    nodes.some((n) => {
      const icon = iconOf(n);
      return icon !== null && !(n.type === PERSON && icon === PERSON_ICON);
    })
  )
    notes.push(t('export.icons'));
  if (nodes.some((n) => typeof n.data.color === 'string' && n.data.color !== ''))
    notes.push(t('export.colors'));
  if (nodes.some((n) => isElement(n) && (shapeOf(n) === 'browser' || shapeOf(n) === 'mobile')))
    notes.push(t('export.shapes'));
  if (diagramOf(doc).relations.some((r) => r.plain)) notes.push(t('export.lines'));
  if (nodes.some((n) => descriptionOf(n).includes('\n'))) notes.push(t('export.multiline'));
  if (legendLost && isLegendOn(doc)) notes.push(t('export.legend'));
  return notes;
}

const PLANTUML_QUOTE = (text: string) => `"${text.replace(/"/g, "'")}"`;
const MERMAID_QUOTE = (text: string) => `"${text.replace(/"/g, '#quot;')}"`;

export function exportPlantUml(doc: DiagramDocument): string {
  const diagram = diagramOf(doc);
  return [
    '@startuml',
    `!include <C4/${levelOfDiagram(diagram)}>`,
    ...(diagram.title ? [`title ${diagram.title}`] : []),
    ...macroLines(diagram, { quote: PLANTUML_QUOTE }),
    ...(diagram.legend ? ['SHOW_LEGEND()'] : []),
    '@enduml',
    '',
  ].join('\n');
}

export function exportMermaid(doc: DiagramDocument): string {
  const diagram = diagramOf(doc);
  return [
    LEVEL_MERMAID[levelOfDiagram(diagram)] ?? 'C4Context',
    ...(diagram.title ? [`title ${diagram.title}`] : []),
    ...macroLines(diagram, { quote: MERMAID_QUOTE }),
    '',
  ].join('\n');
}
