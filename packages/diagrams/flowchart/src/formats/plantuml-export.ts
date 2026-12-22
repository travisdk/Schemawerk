// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import { shapeLabel } from '@schemawerk/shapes';
import { laneOf } from '@schemawerk/diagram-common';
import { t } from '../messages';
import { directionOf, iconOf, isLane, isShape, shapeOf } from '../model';
import { ENDING_OF } from './plantuml-shapes';
import { writeFlow } from './plantuml-write';

/** Eksporterer som PlantUML activity (ny syntaks). */
export function toPlantUmlFlowchart(doc: DiagramDocument): string {
  const title = doc.metadata.title ? [`title ${doc.metadata.title}`] : [];
  return `${['@startuml', ...title, ...writeFlow(doc).lines, '@enduml'].join('\n')}\n`;
}

/** Det PlantUML ikke kan vise af dokumentet. */
export function plantUmlExportWarnings(doc: DiagramDocument): readonly string[] {
  const shapes = doc.nodes.filter(isShape);
  const warnings: string[] = [];
  if (shapes.some(iconOf)) warnings.push(t('warning.icons'));
  if (directionOf(doc) === 'right' && !doc.nodes.some(isLane))
    warnings.push(t('warning.direction'));
  const odd = shapes.map(shapeOf).filter((s) => s !== 'decision' && !ENDING_OF[s]);
  for (const shape of new Set(odd))
    warnings.push(t('warning.shapeAsProcess', { shape: shapeLabel(shape) }));
  const laned = doc.nodes.filter(isLane).length > 0;
  if (laned && shapes.some((n) => !laneOf(n))) warnings.push(t('warning.laneless'));
  const lost = writeFlow(doc).lost;
  if (lost > 0) warnings.push(t('warning.lostArrows', { count: lost }));
  return warnings;
}
