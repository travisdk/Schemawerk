// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setEdgeData,
  type Command,
  type DiagramAction,
  type DiagramEdge,
  type DiagramType,
  type EdgeSide,
  type EditorContext,
  type Point,
  type Rect,
} from '@schemawerk/core';
import { t } from './messages';

type End = 'source' | 'target';

const KEYS: Record<End, string> = { source: 'sourceSide', target: 'targetSide' };
const SIDES: readonly EdgeSide[] = ['top', 'right', 'bottom', 'left'];

/** Den side brugeren har valgt for en ende af relationen, hvis nogen (ellers vælger linjeføringen). */
export function forcedSide(
  edge: { readonly data?: Readonly<Record<string, unknown>> },
  end: End,
): EdgeSide | undefined {
  const value = edge.data?.[KEYS[end]];
  return SIDES.find((s) => s === value);
}

export const hasForcedSides = (edge: DiagramEdge) =>
  forcedSide(edge, 'source') !== undefined || forcedSide(edge, 'target') !== undefined;

/** Hvilken af de tilladte sider et punkt ligger nærmest, set fra kassens midte. */
export function nearestSide(
  rect: Rect,
  point: Point,
  allowed: readonly EdgeSide[] = SIDES,
): EdgeSide | null {
  const dx = (point.x - (rect.x + rect.width / 2)) / Math.max(rect.width, 1);
  const dy = (point.y - (rect.y + rect.height / 2)) / Math.max(rect.height, 1);
  const score: Record<EdgeSide, number> = { right: dx, left: -dx, bottom: dy, top: -dy };
  const best = [...allowed].sort((a, b) => score[b] - score[a])[0];
  return best ?? null;
}

/** Gemmer (eller, ved null, nulstiller) siden for én ende. */
export function setEdgeSide(id: string, end: End, side: EdgeSide | null): Command {
  return setEdgeData(id, KEYS[end], side ?? undefined, t('command.edgeSide'));
}

export function clearEdgeSides(id: string): Command {
  return composite(t('action.autoPlacement'), [
    setEdgeData(id, KEYS.source, undefined),
    setEdgeData(id, KEYS.target, undefined),
    setEdgeData(id, 'labelAt', undefined),
  ]);
}

const selectedEdge = (ctx: EditorContext) =>
  ctx.selection ? ctx.doc.edges.find((e) => e.id === ctx.selection) : undefined;

/** Enderne kan trækkes til en anden side; `allowed` begrænser hvilke (ER: kun venstre og højre). */
export function edgeEnds(allowed?: readonly EdgeSide[]): NonNullable<DiagramType['edgeEnds']> {
  return {
    sideAt(ctx, edgeId, end, point) {
      const edge = ctx.doc.edges.find((e) => e.id === edgeId);
      const node = ctx.layout.nodes.get(edge?.[end] ?? '');
      return node ? nearestSide(node, point, allowed) : null;
    },
    setSide(ctx, edgeId, end, side) {
      const edge = ctx.doc.edges.find((e) => e.id === edgeId);
      if (!edge) return null;
      if (side !== null && allowed && !allowed.includes(side)) return null;
      return { command: setEdgeSide(edgeId, end, side) };
    },
  };
}

/** «Automatisk placering» på en relation, hvor brugeren har valgt sider eller flyttet teksten. */
export const autoPlacementAction: DiagramAction = {
  id: 'auto-placement',
  label: t('action.autoPlacement'),
  menu: 'element',
  toolbar: false,
  isEnabled(ctx) {
    const edge = selectedEdge(ctx);
    return Boolean(edge && (hasForcedSides(edge) || edge.data.labelAt !== undefined));
  },
  run(ctx) {
    const edge = selectedEdge(ctx);
    return edge ? { command: clearEdgeSides(edge.id) } : null;
  },
};
