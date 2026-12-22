// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect, NodeLayout, Point } from '@schemawerk/core';
import { ROOT_NODE } from './constants';
import { detachToFree, moveFreeTopic, setBranchSide } from './free';
import { layoutOf } from './map-layout';
import { buildTree } from './tree';

/** Hvor langt et dybere emne skal trækkes fra sin plads, før det tages ud af træet. */
const DETACH_DISTANCE = 60;
/** Hvor langt fra roden en hovedgren kan slippes og stadig høre til træet (så den kun skifter side). */
const BRANCH_REACH = { x: 380, y: 160 };

/** Flytning af et frit emne (bruges også til forhåndsvisningen under trækket). */
export function moveFree(ctx: EditorContext, id: string, position: Point): EditorEffect | null {
  const command = moveFreeTopic(ctx.doc, id, position);
  return command ? { command, select: id } : null;
}

function branchDrop(
  ctx: EditorContext,
  id: string,
  box: NodeLayout,
  at: Point,
): EditorEffect | null {
  const root = ctx.layout.nodes.get(buildTree(ctx.doc).rootId);
  if (!root) return null;
  const dx = at.x + box.width / 2 - (root.x + root.width / 2);
  const dy = at.y + box.height / 2 - (root.y + root.height / 2);
  const near =
    Math.abs(dx) <= root.width / 2 + BRANCH_REACH.x &&
    Math.abs(dy) <= ctx.layout.bounds.height / 2 + BRANCH_REACH.y;
  if (!near) {
    const command = detachToFree(ctx.doc, id, at);
    return command ? { command, select: id } : null;
  }
  if (layoutOf(ctx.doc) !== 'balanced') return null;
  const command = setBranchSide(ctx.doc, id, dx < 0 ? 'left' : 'right');
  const current = ctx.doc.nodes.find((n) => n.id === id)?.data.side;
  return command && current !== (dx < 0 ? 'left' : 'right') ? { command, select: id } : null;
}

/**
 * Et emne sluppet på tomt lærred: et frit emne flyttes; en hovedgren skifter side om roden eller (langt væk)
 * bliver frit; et dybere emne bliver frit, når det er trukket et godt stykke væk.
 */
export function canvasDrop(ctx: EditorContext, id: string, at: Point): EditorEffect | null {
  const node = ctx.doc.nodes.find((n) => n.id === id);
  const box = ctx.layout.nodes.get(id);
  if (!node || !box || node.type === ROOT_NODE) return null;
  if (node.data.free === true) return moveFree(ctx, id, at);
  const tree = buildTree(ctx.doc);
  if (tree.parent.get(id) === tree.rootId) return branchDrop(ctx, id, box, at);
  if (Math.hypot(at.x - box.x, at.y - box.y) < DETACH_DISTANCE) return null;
  const command = detachToFree(ctx.doc, id, at);
  return command ? { command, select: id } : null;
}

/** Typens træk-og-slip-krog for frie emner og tomt lærred. */
export const freeDrop = { moveNode: moveFree, dropOnCanvas: canvasDrop };
