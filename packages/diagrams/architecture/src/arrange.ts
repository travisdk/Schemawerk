// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, Point, Rect } from '@schemawerk/core';
import { arrangeLayered, type ArrangeEdge, type ArrangeNode } from '@schemawerk/diagram-common';
import { ARROW, ZONE_NODE } from './constants';
import { measureComponent } from './measure';
import { ancestorsOf, childrenOf } from './model';
import { titleWidth, ZONE_STYLE } from './zones';

interface Arranged {
  readonly size: { width: number; height: number };
  /** Positioner relativt til zonens øverste venstre hjørne (indholdet), også i dybden. */
  readonly inside: ReadonlyMap<string, Point>;
}

/** Den af gruppens direkte børn, `id` ligger i (eller selv er). */
function directChild(doc: DiagramDocument, group: string | null, id: string): string | null {
  const chain = [id, ...ancestorsOf(doc, id)];
  const index = group === null ? chain.length : chain.indexOf(group);
  return index > 0 ? (chain[index - 1] ?? null) : null;
}

function groupEdges(doc: DiagramDocument, group: string | null): ArrangeEdge[] {
  return doc.edges.flatMap((e) => {
    const source = directChild(doc, group, e.source);
    const target = directChild(doc, group, e.target);
    if (!source || !target || source === target) return [];
    return [
      { source, target, direction: e.type === ARROW ? ('down' as const) : ('none' as const) },
    ];
  });
}

/** Lægger en gruppes børn op; en underzone får størrelsen af sit eget indhold. */
function arrangeGroup(doc: DiagramDocument, group: string | null): Arranged {
  const children = childrenOf(doc, group);
  const nested = new Map<string, Arranged>();
  const boxes: ArrangeNode[] = children.map((node: DiagramNode) => {
    if (node.type !== ZONE_NODE) return { id: node.id, ...measureComponent(node) };
    const arranged = arrangeGroup(doc, node.id);
    // Zonen er mindst så bred som sin titel kræver, med indholdet midt i (som `zones.ts` tegner den).
    const width = Math.max(arranged.size.width, titleWidth(node));
    const shift = (width - arranged.size.width) / 2;
    const inside = new Map(
      [...arranged.inside].map(([id, p]) => [id, { x: p.x + shift, y: p.y }] as const),
    );
    nested.set(node.id, { size: arranged.size, inside });
    return { id: node.id, width, height: arranged.size.height };
  });
  const positions = boxes.length ? arrangeLayered(boxes, groupEdges(doc, group)) : new Map();
  const inside = new Map<string, Point>();
  const offset =
    group === null
      ? { x: 0, y: 0 }
      : { x: ZONE_STYLE.padding, y: ZONE_STYLE.title + ZONE_STYLE.padding };
  const rects: Rect[] = [];
  for (const box of boxes) {
    const p = positions.get(box.id) ?? { x: 0, y: 0 };
    const at = { x: p.x + offset.x, y: p.y + offset.y };
    inside.set(box.id, at);
    rects.push({ ...at, width: box.width, height: box.height });
    for (const [id, q] of nested.get(box.id)?.inside ?? [])
      inside.set(id, { x: at.x + q.x, y: at.y + q.y });
  }
  const right = Math.max(0, ...rects.map((r) => r.x + r.width));
  const bottom = Math.max(0, ...rects.map((r) => r.y + r.height));
  const size = boxes.length
    ? { width: right + ZONE_STYLE.padding, height: bottom + ZONE_STYLE.padding }
    : { width: ZONE_STYLE.emptyWidth, height: ZONE_STYLE.emptyHeight };
  return { size, inside };
}

/** Automatisk layout: lagdelt, med hver zone lagt op for sig og derefter placeret som ét element. */
export function arrangeArchitecture(doc: DiagramDocument): Map<string, Point> {
  return new Map(arrangeGroup(doc, null).inside);
}
