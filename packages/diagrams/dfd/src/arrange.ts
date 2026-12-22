// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  EditorContext,
  EditorEffect,
  LayoutResult,
  Point,
} from '@schemawerk/core';
import { arrangeLayered, moveNodes } from '@schemawerk/diagram-common';
import { boundaryOf, flowsAt, nodesAt } from './model';
import { measureElement } from './measure';
import { notationOf } from './notation';

/** Lagdelt placering af ét niveau: dataene løber oppefra og ned. Strømme fra kanten tæller ikke. */
export function arrangeDfd(
  doc: DiagramDocument,
  scope: string | null,
  layout?: LayoutResult,
): Map<string, Point> {
  const notation = notationOf(doc);
  return arrangeLayered(
    nodesAt(doc, scope).map((n) => {
      // Editorens målte størrelser, hvis de findes; ellers et estimat.
      const size = layout?.nodes.get(n.id) ?? measureElement(n.type, n.text, notation);
      return { id: n.id, width: size.width, height: size.height };
    }),
    flowsAt(doc, scope)
      .filter((e) => e.source !== e.target && !boundaryOf(e))
      .map((e) => ({ source: e.source, target: e.target, direction: 'down' as const })),
  );
}

export function arrangeEffect(ctx: EditorContext): EditorEffect | null {
  const command = moveNodes(ctx.doc, arrangeDfd(ctx.doc, ctx.scope ?? null, ctx.layout));
  return command ? { command } : null;
}
