// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, Point, Rect } from '@schemawerk/core';
import { containerAt } from './container-drop';
import { nodePosition } from './freeform';
import { unionRects } from './geometry';

/** Lodrette baner side om side (`columns`) eller vandrette baner under hinanden (`rows`). */
export type LaneAxis = 'columns' | 'rows';

export interface LaneSpec {
  readonly laneType: string;
  readonly style: {
    readonly title: number;
    readonly padding: number;
    readonly emptyWidth: number;
    readonly emptyHeight: number;
  };
  /** Elementer der kan ligge i en bane (ikke banerne selv). */
  isMember(node: DiagramNode): boolean;
  size(node: DiagramNode): { readonly width: number; readonly height: number };
  axis(doc: DiagramDocument): LaneAxis;
  readonly labels: {
    readonly move: string;
    readonly moveLane: string;
    readonly deleteLane: string;
    readonly laneWidth: string;
    readonly arrangeLanes: string;
  };
}

/**
 * Al banegeometri regnes, som om banerne var lodrette. Vandrette baner spejles om diagonalen før og
 * efter; spejlingen er sin egen omvendte.
 */
export const flipPoint = (axis: LaneAxis, p: Point): Point =>
  axis === 'rows' ? { x: p.y, y: p.x } : p;

export const flip = (axis: LaneAxis, r: Rect): Rect =>
  axis === 'rows' ? { x: r.y, y: r.x, width: r.height, height: r.width } : r;

export function laneOf(node: DiagramNode): string | null {
  return typeof node.data.lane === 'string' ? node.data.lane : null;
}

/** Ekstra bredde før og efter indholdet, som brugeren har trukket banen ud med. */
export function laneExtra(lane: DiagramNode): { left: number; right: number } {
  const value = (key: string) => {
    const v = lane.data[key];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  };
  return { left: value('padLeft'), right: value('padRight') };
}

export const lanesOf = (spec: LaneSpec, doc: DiagramDocument): DiagramNode[] =>
  doc.nodes.filter((n) => n.type === spec.laneType);

/** Banerne deler top og bund og omslutter deres medlemmer på tværs. */
export function laneRects(
  spec: LaneSpec,
  doc: DiagramDocument,
  members: ReadonlyMap<string, Rect>,
  exclude?: string,
): Map<string, Rect> {
  const axis = spec.axis(doc);
  const byLane = new Map<string, Rect[]>();
  for (const node of doc.nodes) {
    const lane = laneOf(node);
    const rect = members.get(node.id);
    if (!lane || !rect || node.id === exclude) continue;
    byLane.set(lane, [...(byLane.get(lane) ?? []), flip(axis, rect)]);
  }
  const all = [...byLane.values()].flat();
  const { style } = spec;
  const p = style.padding;
  const shared = all.length > 0 ? unionRects(all) : null;
  const top = shared ? shared.y - p - style.title : null;
  const height = shared ? shared.height + 2 * p + style.title : style.emptyHeight;
  const result = new Map<string, Rect>();
  for (const lane of lanesOf(spec, doc)) {
    const own = byLane.get(lane.id) ?? [];
    const stored = flipPoint(axis, nodePosition(lane));
    const extra = laneExtra(lane);
    const inner =
      own.length > 0
        ? unionRects(own)
        : { x: stored.x + p, y: stored.y, width: style.emptyWidth - 2 * p, height: 0 };
    const rect = {
      x: inner.x - p - extra.left,
      y: top ?? (own.length > 0 ? inner.y : stored.y),
      width: inner.width + 2 * p + extra.left + extra.right,
      height,
    };
    result.set(lane.id, flip(axis, rect));
  }
  return result;
}

/** Banernes rektangler (uden `exclude`s bidrag) ud fra elementernes gemte positioner. */
export function laneBoxes(
  spec: LaneSpec,
  doc: DiagramDocument,
  exclude?: string,
): Map<string, Rect> {
  const members = new Map<string, Rect>();
  for (const node of doc.nodes) {
    if (node.type === spec.laneType || !spec.isMember(node)) continue;
    const { width, height } = spec.size(node);
    members.set(node.id, { ...nodePosition(node), width, height });
  }
  return laneRects(spec, doc, members, exclude);
}

/** Banen et element med sit øverste venstre hjørne i `at` ville havne i. */
export function laneDroppedIn(
  spec: LaneSpec,
  doc: DiagramDocument,
  id: string,
  at: Point,
): string | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || node.type === spec.laneType) return null;
  const { width, height } = spec.size(node);
  return containerAt({ ...at, width, height }, laneBoxes(spec, doc, id));
}

export const laneAt = (
  spec: LaneSpec,
  doc: DiagramDocument,
  point: Point,
  exclude?: string,
): string | null => containerAt({ ...point, width: 0, height: 0 }, laneBoxes(spec, doc, exclude));
