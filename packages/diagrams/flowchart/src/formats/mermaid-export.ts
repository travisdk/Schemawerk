// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { shapeLabel } from '@schemawerk/shapes';
import { colorPaint, laneOf, mermaidEscape, mermaidHeader } from '@schemawerk/diagram-common';
import { t } from '../messages';
import {
  colorIdOf,
  directionOf,
  iconOf,
  isFlow,
  isLane,
  isShape,
  labelOf,
  shapeOf,
} from '../model';
import { CLASSIC, EXTENDED } from './mermaid-shapes';

const quote = (text: string) =>
  `"${mermaidEscape(text).replace(/"/g, '#quot;').replace(/\n/g, '<br/>')}"`;

/** Figuren med sin form og tekst. */
function declaration(ref: string, node: DiagramNode): string {
  const shape = shapeOf(node);
  const classic = CLASSIC[shape];
  if (classic) return `${ref}${classic[0]}${quote(node.text)}${classic[1]}`;
  return `${ref}@{ shape: ${EXTENDED[shape] ?? 'rect'}, label: ${quote(node.text)} }`;
}

function colorLine(ref: string, node: DiagramNode): string | null {
  const color = colorIdOf(node);
  if (!color) return null;
  const paint = colorPaint(color, 'light');
  return `  style ${ref} fill:${paint.fill},stroke:${paint.line}`;
}

/** Eksporterer som Mermaid-flowchart; svømmebaner bliver subgraphs. */
export function toMermaidFlowchart(doc: DiagramDocument): string {
  const out = mermaidHeader(
    `flowchart ${directionOf(doc) === 'right' ? 'LR' : 'TD'}`,
    doc.metadata.title,
  );
  const shapes = doc.nodes.filter(isShape);
  const refs = new Map(shapes.map((n, i) => [n.id, `n${i + 1}`]));
  const lanes = doc.nodes.filter(isLane);
  const inLane = new Set(lanes.map((l) => l.id));
  const declare = (n: DiagramNode, indent: string) =>
    out.push(`${indent}${declaration(refs.get(n.id) ?? '', n)}`);
  for (const n of shapes) if (!inLane.has(laneOf(n) ?? '')) declare(n, '  ');
  lanes.forEach((lane, i) => {
    out.push(`  subgraph L${i + 1} [${quote(lane.text)}]`);
    for (const n of shapes) if (laneOf(n) === lane.id) declare(n, '    ');
    out.push('  end');
  });
  for (const edge of doc.edges.filter(isFlow)) {
    const source = refs.get(edge.source);
    const target = refs.get(edge.target);
    if (!source || !target) continue;
    const label = labelOf(edge);
    out.push(`  ${source} -->${label ? `|${quote(label)}|` : ''} ${target}`);
  }
  for (const n of shapes) {
    const line = colorLine(refs.get(n.id) ?? '', n);
    if (line) out.push(line);
  }
  return `${out.join('\n')}\n`;
}

/** Det Mermaid ikke kan vise af dokumentet. */
export function mermaidExportWarnings(doc: DiagramDocument): readonly string[] {
  const warnings: string[] = [];
  const shapes = doc.nodes.filter(isShape);
  if (shapes.some(iconOf)) warnings.push(t('warning.icons'));
  const missing = shapes.map(shapeOf).filter((s) => !CLASSIC[s] && !EXTENDED[s]);
  for (const shape of new Set(missing))
    warnings.push(t('warning.shapeAsProcess', { shape: shapeLabel(shape) }));
  return warnings;
}
