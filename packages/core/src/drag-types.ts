// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from './model';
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

/** Et håndtag på den markerede linje: en ende, et knækpunkt, eller et midtpunkt der kan trækkes ud til et nyt knækpunkt. */
export interface LineHandle {
  readonly id: string;
  readonly kind: 'end' | 'bend' | 'add';
  readonly at: Point;
}

/** Frie linjer har håndtag; slippes et håndtag, giver typen effekten (se `DiagramType.lineHandles`). */
export interface LineHandles {
  handles(ctx: EditorContext, edgeId: string): readonly LineHandle[];
  /** Håndtaget er sluppet i `point` (diagramkoordinater); `alt` slår fastlåsning til gitter og figurer fra. */
  drop(
    ctx: EditorContext,
    edgeId: string,
    handleId: string,
    point: Point,
    options: { readonly alt: boolean },
  ): EditorEffect | null;
}

export interface MultiSelection {
  /** Alle markerede elementer (den valgte, hvis kun ét), så handlinger kan virke på dem alle. */
  readonly selected?: readonly string[];
}

export interface GroupAndLines {
  /**
   * Elementer der markeres sammen med et element (en gruppe); tom eller ét element: ingen gruppe.
   * Dobbeltklik på et medlem af en markeret gruppe går ind i gruppen og markerer kun det.
   */
  selectionGroup?(doc: DiagramDocument, id: string): readonly string[];
  /** Håndtag på den markerede linje (ender og knækpunkter), som kan trækkes frit. */
  readonly lineHandles?: LineHandles;
}
