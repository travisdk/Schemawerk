// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect } from '@schemawerk/core';
import { addChild, addSibling, deleteSubtree, toggleCollapse } from './commands';
import { navigateMap, selectionAfterDelete, type Direction } from './navigation';
import { findRootId } from './tree';

export function target(ctx: EditorContext): string | null {
  if (ctx.selection && ctx.doc.nodes.some((n) => n.id === ctx.selection)) return ctx.selection;
  return findRootId(ctx.doc);
}

export function createChildEffect(ctx: EditorContext): EditorEffect | null {
  const parent = target(ctx);
  if (!parent) return null;
  const { command, nodeId } = addChild(ctx.doc, parent);
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function createSiblingEffect(ctx: EditorContext): EditorEffect | null {
  const node = target(ctx);
  if (!node) return null;
  const { command, nodeId } = addSibling(ctx.doc, node);
  return { command, select: nodeId, edit: { nodeId, fresh: true } };
}

export function deleteEffect(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteSubtree(ctx.doc, ctx.selection);
  if (!command) return null;
  return { command, select: selectionAfterDelete(ctx, ctx.selection) };
}

export function toggleFoldEffect(ctx: EditorContext): EditorEffect | null {
  const node = target(ctx);
  const command = node ? toggleCollapse(ctx.doc, node) : null;
  return command ? { command } : null;
}

export const move =
  (direction: Direction) =>
  (ctx: EditorContext): EditorEffect | null => {
    const next = navigateMap(ctx, direction);
    return next ? { select: next } : null;
  };
