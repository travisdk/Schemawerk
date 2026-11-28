import type { EditorContext, EditorEffect, KeyBinding, Point } from '@diagrammix/core';
import { deleteElement, moveNodeTo, nodePosition } from './freeform';
import { GRID } from './geometry';

/** Er markeringen en node (og ikke en kant)? */
export function selectedNode(ctx: EditorContext) {
  return ctx.selection ? ctx.doc.nodes.find((n) => n.id === ctx.selection) : undefined;
}

export function deleteSelection(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteElement(ctx.doc, ctx.selection);
  return command ? { command, select: null } : null;
}

export function editSelection(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const exists =
    ctx.doc.nodes.some((n) => n.id === ctx.selection) ||
    ctx.doc.edges.some((e) => e.id === ctx.selection);
  return exists ? { edit: { nodeId: ctx.selection } } : null;
}

export type MoveHandler = (ctx: EditorContext, id: string, to: Point) => EditorEffect | null;

const defaultMove: MoveHandler = (ctx, id, to) => {
  const command = moveNodeTo(ctx.doc, id, to);
  return command ? { command } : null;
};

const nudge =
  (dx: number, dy: number, move: MoveHandler) =>
  (ctx: EditorContext): EditorEffect | null => {
    const node = selectedNode(ctx);
    if (!node) return null;
    // Udgangspunktet er layoutets position (rammer kan have en afledt position).
    const shown = ctx.layout.nodes.get(node.id);
    const p = shown ? { x: shown.x, y: shown.y } : nodePosition(node);
    return move(ctx, node.id, { x: p.x + dx, y: p.y + dy });
  };

/** Vælger næste/forrige node i dokumentets rækkefølge (Tab / Shift+Tab). */
const cycle =
  (step: 1 | -1) =>
  (ctx: EditorContext): EditorEffect | null => {
    const nodes = ctx.doc.nodes;
    if (nodes.length === 0) return null;
    const index = nodes.findIndex((n) => n.id === ctx.selection);
    const next =
      index < 0
        ? step === 1
          ? 0
          : nodes.length - 1
        : (index + step + nodes.length) % nodes.length;
    return { select: nodes[next]?.id ?? null };
  };

/**
 * Standardtaster for frit placerede diagrammer: slet, redigér, skub med
 * piletaster (Shift = større skridt) og gå mellem elementer med Tab.
 */
export function freeformKeyboard(
  options: {
    readonly remove?: (ctx: EditorContext) => EditorEffect | null;
    readonly move?: MoveHandler;
  } = {},
): KeyBinding[] {
  const big = GRID * 5;
  const remove = options.remove ?? deleteSelection;
  const move = options.move ?? defaultMove;
  return [
    { key: 'Delete', description: 'Slet valgt element', run: remove },
    { key: 'Backspace', description: 'Slet valgt element', run: remove },
    { key: 'F2', description: 'Redigér', run: editSelection },
    { key: 'Enter', description: 'Redigér', run: editSelection },
    { key: 'ArrowLeft', description: 'Flyt til venstre', run: nudge(-GRID, 0, move) },
    { key: 'ArrowRight', description: 'Flyt til højre', run: nudge(GRID, 0, move) },
    { key: 'ArrowUp', description: 'Flyt op', run: nudge(0, -GRID, move) },
    { key: 'ArrowDown', description: 'Flyt ned', run: nudge(0, GRID, move) },
    {
      key: 'ArrowLeft',
      shift: true,
      description: 'Flyt langt til venstre',
      run: nudge(-big, 0, move),
    },
    {
      key: 'ArrowRight',
      shift: true,
      description: 'Flyt langt til højre',
      run: nudge(big, 0, move),
    },
    { key: 'ArrowUp', shift: true, description: 'Flyt langt op', run: nudge(0, -big, move) },
    { key: 'ArrowDown', shift: true, description: 'Flyt langt ned', run: nudge(0, big, move) },
    { key: 'Tab', description: 'Næste element', run: cycle(1) },
    { key: 'Tab', shift: true, description: 'Forrige element', run: cycle(-1) },
  ];
}

/** Hvor nye elementer skal placeres: midt i det synlige område, ellers ved origo. */
export function placementPoint(ctx: EditorContext, size: { width: number; height: number }) {
  const v = ctx.viewport;
  return v
    ? { x: v.x + v.width / 2 - size.width / 2, y: v.y + v.height / 2 - size.height / 2 }
    : { x: 0, y: 0 };
}
