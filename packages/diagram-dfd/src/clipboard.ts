// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramFragment, EditorContext, Point } from '@schemawerk/core';
import { copyElements, pasteElements } from '@schemawerk/uml-common';
import { PROCESS_NODE, STORE_NODE } from './constants';
import { boundaryOf, nextNumber, parentOf, subtree } from './model';

/** Et element kopieres med sine underdiagrammer; strømme til kanten følger ikke med. */
function copy(doc: DiagramDocument, ids: readonly string[]): DiagramFragment | null {
  const wanted = new Set(ids.flatMap((id) => [...subtree(doc, id)]));
  const fragment = copyElements(doc, [...wanted]);
  return fragment && { ...fragment, edges: fragment.edges.filter((e) => !boundaryOf(e)) };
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
