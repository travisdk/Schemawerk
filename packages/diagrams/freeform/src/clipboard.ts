// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createId,
  type DiagramDocument,
  type DiagramFragment,
  type EditorContext,
  type EditorEffect,
  type JsonValue,
  type Point,
} from '@schemawerk/core';
import { copyElements, pasteElements, snap } from '@schemawerk/diagram-common';
import { expandGroups } from './groups';
import { viaOf } from './layout';
import { isPoint } from './model';

/** Kopi: elementerne med deres grupper og de frie ender, de markerede linjer hører til. */
export function copyFreeform(doc: DiagramDocument, ids: readonly string[]): DiagramFragment | null {
  const wanted = new Set(expandGroups(doc, ids));
  for (const edge of doc.edges) {
    if (!wanted.has(edge.id)) continue;
    for (const end of [edge.source, edge.target]) wanted.add(end);
  }
  // Frie ender kommer kun med, hvis deres linje gør.
  const fragment = copyElements(doc, [...wanted]);
  if (!fragment) return null;
  const nodes = fragment.nodes.filter(
    (n) => !isPoint(n) || fragment.edges.some((e) => e.source === n.id || e.target === n.id),
  );
  return { ...fragment, nodes };
}

/** Indsæt: en indsat gruppe er en ny gruppe, og knækpunkterne flytter med forskydningen. */
export function pasteFreeform(
  ctx: EditorContext,
  fragment: DiagramFragment,
  offset: Point,
): EditorEffect | null {
  const groups = new Map<string, string>();
  const nodes = fragment.nodes.map((n) => {
    const group = typeof n.data.group === 'string' ? n.data.group : null;
    if (!group) return n;
    if (!groups.has(group)) groups.set(group, createId('g'));
    return { ...n, data: { ...n.data, group: groups.get(group) as string } };
  });
  const dx = snap(offset.x);
  const dy = snap(offset.y);
  const edges = fragment.edges.map((e) => {
    if (!Array.isArray(e.data.via)) return e;
    const via = viaOf(e).map((p): JsonValue => ({ x: p.x + dx, y: p.y + dy }));
    return { ...e, data: { ...e.data, via } };
  });
  return pasteElements(ctx, { ...fragment, nodes, edges }, offset);
}
