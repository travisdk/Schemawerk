// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect, Point } from './diagram-type';

/** En side af en kasse, som en relations ende kan sidde på. */
export type EdgeSide = 'top' | 'right' | 'bottom' | 'left';

/** En tynd hjælpelinje under træk, i diagramkoordinater: lodret (`x`) eller vandret (`y`). */
export interface DragGuide {
  readonly axis: 'x' | 'y';
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

export interface DragAssist {
  readonly position: Point;
  readonly guides: readonly DragGuide[];
}

/** Relationers ender kan trækkes til en anden side af kassen (se `DiagramType.edgeEnds`). */
export interface EdgeEnds {
  /** Den side et punkt hører til for en ende (null hvis typen ikke tillader det). */
  sideAt(
    ctx: EditorContext,
    edgeId: string,
    end: 'source' | 'target',
    point: Point,
  ): EdgeSide | null;
  /** Gemmer valget; `null` nulstiller til automatisk placering. */
  setSide(
    ctx: EditorContext,
    edgeId: string,
    end: 'source' | 'target',
    side: EdgeSide | null,
  ): EditorEffect | null;
}
