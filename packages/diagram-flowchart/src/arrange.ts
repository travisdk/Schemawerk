// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, Point } from '@schemawerk/core';
import { arrangeLayered, type ArrangeNode } from '@schemawerk/uml-common';
import { isFlow, isShape, type Direction } from './model';

/**
 * Automatisk layout af figurerne: lagdelt fra top til bund, eller fra venstre mod højre. Pilene peger
 * nedad (eller til højre), så en beslutnings grene lægges ved siden af hinanden, og en løkke tilbage
 * går op mod tidligere trin i stedet for at krydse hele diagrammet.
 */
export function arrangeFlowchart(
  doc: DiagramDocument,
  sizes: ReadonlyMap<string, { readonly width: number; readonly height: number }>,
  direction: Direction,
): Map<string, Point> {
  const across = direction === 'right';
  const nodes: ArrangeNode[] = doc.nodes.filter(isShape).map((node) => {
    const size = sizes.get(node.id) ?? { width: 0, height: 0 };
    return {
      id: node.id,
      width: across ? size.height : size.width,
      height: across ? size.width : size.height,
    };
  });
  const edges = doc.edges
    .filter(isFlow)
    .map((edge) => ({ source: edge.source, target: edge.target, direction: 'down' as const }));
  const placed = arrangeLayered(nodes, edges);
  const result = new Map<string, Point>();
  for (const [id, p] of placed) result.set(id, across ? { x: p.y, y: p.x } : p);
  return result;
}
