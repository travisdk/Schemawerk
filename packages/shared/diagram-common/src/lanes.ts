// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Command, DiagramDocument, Point, Rect } from '@schemawerk/core';
import { arrangeInLanes } from './lane-arrange';
import {
  clearLane,
  moveInLanes,
  nextLanePlace,
  removeInLanes,
  resizeLaneOf,
  tidyLanes,
  withTidyLanes,
} from './lane-edits';
import {
  laneAt,
  laneBoxes,
  laneDroppedIn,
  laneRects,
  type LaneAxis,
  type LaneSpec,
} from './lane-geometry';

export { laneExtra, laneOf, type LaneAxis, type LaneSpec } from './lane-geometry';

/** Svømmebanernes regler for én diagramtype: fælles for alle typer med baner. */
export function createLanes(spec: LaneSpec) {
  return {
    axis: spec.axis,
    rects: (doc: DiagramDocument, members: ReadonlyMap<string, Rect>, exclude?: string) =>
      laneRects(spec, doc, members, exclude),
    boxes: (doc: DiagramDocument, exclude?: string) => laneBoxes(spec, doc, exclude),
    droppedIn: (doc: DiagramDocument, id: string, at: Point) => laneDroppedIn(spec, doc, id, at),
    at: (doc: DiagramDocument, point: Point, exclude?: string) => laneAt(spec, doc, point, exclude),
    move: (doc: DiagramDocument, id: string, to: Point, layout: ReadonlyMap<string, Rect>) =>
      moveInLanes(spec, doc, id, to, layout),
    remove: (doc: DiagramDocument, id: string) => removeInLanes(spec, doc, id),
    tidy: (doc: DiagramDocument) => tidyLanes(spec, doc),
    withTidy: (doc: DiagramDocument, command: Command | null) => withTidyLanes(spec, doc, command),
    nextPlace: (doc: DiagramDocument, shown: ReadonlyMap<string, Rect>) =>
      nextLanePlace(spec, doc, shown),
    clear: (doc: DiagramDocument, laneId: string, figures: ReadonlyMap<string, Rect>) =>
      clearLane(spec, doc, laneId, figures),
    resize: (doc: DiagramDocument, id: string, bounds: Rect) => resizeLaneOf(spec, doc, id, bounds),
    arrange: (doc: DiagramDocument, layered: ReadonlyMap<string, Point>, axis: LaneAxis) =>
      arrangeInLanes(spec, doc, layered, axis),
  };
}
