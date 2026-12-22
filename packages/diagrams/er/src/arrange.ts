// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  EditorContext,
  EditorEffect,
  LayoutResult,
  Point,
} from '@schemawerk/core';
import { arrangeLayered, moveNodes } from '@schemawerk/diagram-common';
import { ENTITY_NODE } from './constants';
import { attributesOf } from './entity';
import { measureEntity } from './layout';

/**
 * Lagdelt placering: den entitet en fremmednøgle peger på, lægges over den
 * entitet der har fremmednøglen (forælder over barn). Relationer uden
 * fremmednøgle lægger målet over kilden.
 */
export function arrangeEr(doc: DiagramDocument, layout?: LayoutResult): Map<string, Point> {
  const entities = doc.nodes.filter((n) => n.type === ENTITY_NODE);
  const holderOf = new Map<string, string>();
  for (const node of entities)
    for (const a of attributesOf(node)) if (a.relation) holderOf.set(a.relation, node.id);
  return arrangeLayered(
    entities.map((n) => {
      // Editorens målte størrelser, hvis de findes; ellers et estimat.
      const { width, height } = layout?.nodes.get(n.id) ?? measureEntity(n);
      return { id: n.id, width, height };
    }),
    doc.edges
      .filter((e) => e.source !== e.target)
      .map((e) =>
        holderOf.get(e.id) === e.target
          ? { source: e.target, target: e.source, direction: 'up' as const }
          : { source: e.source, target: e.target, direction: 'up' as const },
      ),
  );
}

export function arrangeEffect(ctx: EditorContext): EditorEffect | null {
  const command = moveNodes(ctx.doc, arrangeEr(ctx.doc, ctx.layout));
  return command ? { command } : null;
}
