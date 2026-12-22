// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect, Point } from '@schemawerk/core';
import { arrangeFlowchart } from './arrange';
import { placeCommand, setDirection } from './commands';
import { flowchartLanes } from './lanes';
import { directionOf, type Direction } from './model';
import { selectedNode } from '@schemawerk/diagram-common';

export function removeEffect(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = flowchartLanes.withTidy(ctx.doc, flowchartLanes.remove(ctx.doc, ctx.selection));
  return command ? { command, select: null } : null;
}

export function moveEffect(ctx: EditorContext, id: string, to: Point): EditorEffect | null {
  const moved = flowchartLanes.move(ctx.doc, id, to, ctx.layout.nodes);
  const command = flowchartLanes.withTidy(ctx.doc, moved);
  return command ? { command, select: id } : { select: id };
}

export function arrangeEffect(ctx: EditorContext): EditorEffect | null {
  const command = placeCommand(ctx.doc, arrangeFlowchart(ctx.doc));
  return command ? { command } : null;
}

export function directionEffect(direction: Direction) {
  return (ctx: EditorContext): EditorEffect | null => {
    if (directionOf(ctx.doc) === direction) return null;
    return { command: setDirection(ctx.doc, direction, arrangeFlowchart(ctx.doc, direction)) };
  };
}

export const pickIconEffect = (ctx: EditorContext): EditorEffect | null => {
  const node = selectedNode(ctx);
  return node && ctx.doc.nodes.some((n) => n.id === node.id && n.type === 'flowchart.shape')
    ? { pickIcon: node.id }
    : null;
};
