// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, Point } from '@schemawerk/core';
import { arrangeLayered, nodePosition } from '@schemawerk/diagram-common';
import { DOCUMENT_KEY } from './constants';
import { flowchartLanes } from './lanes';
import { measureShape } from './measure';
import { directionOf, isFlow, isLane, isShape, type Direction } from './model';

/** Placeringen i banerne, hvor banerne bagefter er samlet til én tabel uden mellemrum. */
function tidied(
  doc: DiagramDocument,
  direction: Direction,
  layered: ReadonlyMap<string, Point>,
): Map<string, Point> {
  const axis = direction === 'right' ? 'rows' : 'columns';
  const positions = flowchartLanes.arrange(doc, layered, axis);
  const current = { ...(doc.styles[DOCUMENT_KEY] ?? {}), direction };
  let placed: DiagramDocument = {
    ...doc,
    styles: { ...doc.styles, [DOCUMENT_KEY]: current },
    nodes: doc.nodes.map((n) => {
      const p = positions.get(n.id);
      return p ? { ...n, data: { ...n.data, x: p.x, y: p.y } } : n;
    }),
  };
  placed = flowchartLanes.tidy(placed)?.apply(placed).doc ?? placed;
  return new Map(placed.nodes.map((n) => [n.id, nodePosition(n)]));
}

/**
 * Automatisk layout: lagdelt fra top til bund, eller fra venstre mod højre. Pilene peger nedad (eller
 * til højre), så en beslutnings grene lægges ved siden af hinanden, og en løkke tilbage går op mod
 * tidligere trin. Med svømmebaner får hver bane sin egen stribe.
 */
export function arrangeFlowchart(
  doc: DiagramDocument,
  direction: Direction = directionOf(doc),
): Map<string, Point> {
  const across = direction === 'right';
  const nodes = doc.nodes.filter(isShape).map((node) => {
    const size = measureShape(node);
    return {
      id: node.id,
      width: across ? size.height : size.width,
      height: across ? size.width : size.height,
    };
  });
  const edges = doc.edges
    .filter(isFlow)
    .map((edge) => ({ source: edge.source, target: edge.target, direction: 'down' as const }));
  const layered = arrangeLayered(nodes, edges);
  if (doc.nodes.some(isLane)) return tidied(doc, direction, layered);
  if (!across) return layered;
  return new Map([...layered].map(([id, p]) => [id, { x: p.y, y: p.x }]));
}
