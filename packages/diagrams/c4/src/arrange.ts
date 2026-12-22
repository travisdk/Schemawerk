// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite, type Command, type DiagramDocument, type Point } from '@schemawerk/core';
import {
  arrangeLayered,
  moveNodes,
  type ArrangeEdge,
  type ArrangeNode,
} from '@schemawerk/diagram-common';
import { ARROW } from './constants';
import { settleFrames } from './frames';
import { relationsAt } from './derived';
import { isBoundary, ownerOf, visibleAt } from './model';
import { layoutC4 } from './layout';
import { t } from './messages';

/** Automatisk layout af niveauets egne elementer: lagdelt, grænser følger deres indhold. */
export function arrangeC4(doc: DiagramDocument, scope: string | null): Map<string, Point> {
  const layout = layoutC4(doc, { scope });
  const shown = visibleAt(doc, scope);
  const boxes: ArrangeNode[] = [];
  for (const id of shown) {
    const node = doc.nodes.find((n) => n.id === id);
    const rect = layout.nodes.get(id);
    // Kun niveauets egne elementer: personer og systemer vises på flere niveauer og flyttes ikke her.
    if (!node || !rect || isBoundary(node) || ownerOf(node) !== scope) continue;
    boxes.push({ id, width: rect.width, height: rect.height });
  }
  const ids = new Set(boxes.map((b) => b.id));
  const edges: ArrangeEdge[] = relationsAt(doc, scope)
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((e) => ({
      source: e.source,
      target: e.target,
      direction: e.type === ARROW ? ('down' as const) : ('none' as const),
    }));
  return boxes.length ? arrangeLayered(boxes, edges) : new Map();
}

/**
 * «Arrangér» på et niveau: lagdelt placering og derefter skub af ikke-medlemmer ud af grænserne. Det er
 * samme regel som ved import og flytning, så et element der ikke hører til en grænse aldrig ligger i den.
 */
export function arrangeCommand(doc: DiagramDocument, scope: string | null): Command | null {
  const moved = moveNodes(doc, arrangeC4(doc, scope));
  const after = moved ? moved.apply(doc).doc : doc;
  const settled = settleFrames(after);
  if (moved && settled) return composite(t('command.arrange'), [moved, settled]);
  return moved ?? settled;
}
