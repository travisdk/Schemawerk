// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DragGuide, Rect, ResizeOptions } from '@schemawerk/core';
import { SNAP_DISTANCE } from './drag-assist';
import { snap } from './geometry';

type Axis = 'x' | 'y';

const stops = (box: Rect, axis: Axis) => {
  const [start, size] = axis === 'x' ? [box.x, box.width] : [box.y, box.height];
  return [start, start + size / 2, start + size];
};

/** Den trukne kant: et andet elements kant eller midte tæt på, ellers gitteret. */
function snapEdge(
  at: number,
  others: readonly Rect[],
  axis: Axis,
  moving: Rect,
  alt: boolean,
): { at: number; guide?: DragGuide } {
  if (!alt)
    for (const other of others)
      for (const target of stops(other, axis))
        if (Math.abs(target - at) <= SNAP_DISTANCE) {
          const cross: Axis = axis === 'x' ? 'y' : 'x';
          const spans = [other, moving].map((b) => stops(b, cross));
          const from = Math.min(...spans.map((s) => s[0] as number));
          const to = Math.max(...spans.map((s) => s[2] as number));
          return { at: target, guide: { axis, at: target, from, to } };
        }
  return { at: snap(at) };
}

/** De trukne kanter snappet; de andre kanter rører sig ikke. */
export function snapResized(
  wanted: Rect,
  others: readonly Rect[],
  { edges, alt }: ResizeOptions,
): { bounds: Rect; guides: DragGuide[] } {
  const guides: DragGuide[] = [];
  const edge = (at: number, axis: Axis, moved: boolean | undefined) => {
    if (!moved) return at;
    const result = snapEdge(at, others, axis, wanted, alt);
    if (result.guide) guides.push(result.guide);
    return result.at;
  };
  const left = edge(wanted.x, 'x', edges.left);
  const right = edge(wanted.x + wanted.width, 'x', edges.right);
  const top = edge(wanted.y, 'y', edges.top);
  const bottom = edge(wanted.y + wanted.height, 'y', edges.bottom);
  return { bounds: { x: left, y: top, width: right - left, height: bottom - top }, guides };
}
