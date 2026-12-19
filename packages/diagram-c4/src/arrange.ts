// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, Point } from '@schemawerk/core';
import { arrangeLayered, type ArrangeEdge, type ArrangeNode } from '@schemawerk/uml-common';
import { ARROW } from './constants';
import { edgesAt, isBoundary, visibleAt } from './model';
import { layoutC4 } from './layout';

/** Automatisk layout af de elementer der vises på niveauet: lagdelt, grænser følger deres indhold. */
export function arrangeC4(doc: DiagramDocument, scope: string | null): Map<string, Point> {
  const layout = layoutC4(doc, { scope });
  const shown = visibleAt(doc, scope);
  const boxes: ArrangeNode[] = [];
  for (const id of shown) {
    const node = doc.nodes.find((n) => n.id === id);
    const rect = layout.nodes.get(id);
    if (!node || !rect || isBoundary(node)) continue;
    boxes.push({ id, width: rect.width, height: rect.height });
  }
  const ids = new Set(boxes.map((b) => b.id));
  const edges: ArrangeEdge[] = edgesAt(doc, scope)
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((e) => ({
      source: e.source,
      target: e.target,
      direction: e.type === ARROW ? ('down' as const) : ('none' as const),
    }));
  return boxes.length ? arrangeLayered(boxes, edges) : new Map();
}
