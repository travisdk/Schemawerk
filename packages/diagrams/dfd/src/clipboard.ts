// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramFragment, EditorContext, Point } from '@schemawerk/core';
import { copyElements, pasteElements } from '@schemawerk/diagram-common';
import { PROCESS_NODE, STORE_NODE } from './constants';
import { boundaryOf, levelOf, nextNumber, nodeById, parentOf, subtree } from './model';

/**
 * Et element kopieres med alt under sig: underdiagrammer og alle niveauer. Dertil følger forbindelserne, så
 * kopien er komplet: forælderens strømme ind og ud af processen, og de ydre ender af strømmene til kanten.
 */
function copy(doc: DiagramDocument, ids: readonly string[]): DiagramFragment | null {
  const wanted = new Set(ids.flatMap((id) => [...subtree(doc, id)]));
  for (const id of ids) for (const other of outerEnds(doc, id)) wanted.add(other);
  return copyElements(doc, [...wanted]);
}

/** Noderne uden for processen, som dens strømme går til: forælderens strømme og de ydre ender af kanten. */
function outerEnds(doc: DiagramDocument, id: string): string[] {
  const node = nodeById(doc, id);
  const inside = subtree(doc, id);
  const ends: string[] = [];
  for (const edge of doc.edges) {
    const parentLevel = edge.source === id || edge.target === id;
    const toEdge = boundaryOf(edge) !== null && levelOf(doc, edge) === id;
    if (parentLevel && !boundaryOf(edge) && levelOf(doc, edge) === parentOf(node)) {
      ends.push(edge.source, edge.target);
    } else if (toEdge) {
      ends.push(edge.source, edge.target);
    }
  }
  return ends.filter((end) => !inside.has(end) && nodeById(doc, end) !== undefined);
}

/** Indsætter på det åbne niveau med nye numre; kun de øverste indsatte markeres. */
function paste(ctx: EditorContext, fragment: DiagramFragment, offset: Point) {
  const copied = new Set(fragment.nodes.map((n) => n.id));
  const scope = ctx.scope ?? null;
  const top = fragment.nodes.filter((n) => !copied.has(parentOf(n) ?? ''));
  const next = new Map<string, number>();
  const nodes = fragment.nodes.map((node) => {
    if (!top.includes(node)) return node;
    const { parent: _old, ...data } = node.data;
    const numbered = node.type === PROCESS_NODE || node.type === STORE_NODE;
    const number = numbered ? (next.get(node.type) ?? nextNumber(ctx.doc, node.type, scope)) : 0;
    if (numbered) next.set(node.type, number + 1);
    return {
      ...node,
      data: { ...data, ...(numbered ? { number } : {}), ...(scope ? { parent: scope } : {}) },
    };
  });
  const effect = pasteElements(ctx, { ...fragment, nodes }, offset);
  if (!effect?.select) return effect;
  const all = [effect.select, ...(effect.selectAlso ?? [])];
  const [first, ...rest] = fragment.nodes.flatMap((n, i) =>
    top.includes(n) ? [all[i] ?? ''] : [],
  );
  return { ...effect, select: first ?? null, selectAlso: rest };
}

export const dfdClipboard = { copy, paste } as const;
