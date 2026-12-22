// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  edgesFirst,
  existsIn,
  type Command,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type LayoutResult,
  type Point,
} from '@schemawerk/core';
import { deleteElement, moveNodes } from './freeform';
import { t } from './messages';

/**
 * Byggesten til diagramtypernes `moveElements` og `deleteElements`: mange
 * elementer i én kommando (ét undo-trin) og med så få layoutberegninger som
 * muligt.
 */

export type ElementMove = (
  doc: DiagramDocument,
  layout: LayoutResult,
  id: string,
  to: Point,
) => Command | null;

export type ElementDelete = (
  doc: DiagramDocument,
  layout: LayoutResult,
  id: string,
) => Command | null;

export interface BulkMoveOptions {
  /** Typens layout, til at genberegne efter rammer (der flytter deres indhold med). */
  readonly layout: (doc: DiagramDocument) => LayoutResult;
  /**
   * Indholdet af en ramme (systemgrænse, svømmebane, sammensat tilstand), som
   * flytter med den; null hvis noden ikke er en ramme.
   */
  readonly contents?: (doc: DiagramDocument, id: string) => readonly string[] | null;
}

/**
 * Flytter mange elementer med typens enkeltflytning. Rammer flyttes først,
 * hver med et nyt layout bagefter (de flytter indhold og ændrer hvor andre
 * lander); alle øvrige flyttes derefter mod ét fælles layout. Indhold af en
 * flyttet ramme flyttes ikke igen, så intet flyttes to gange.
 */
export function bulkMove(move: ElementMove, options: BulkMoveOptions) {
  return (ctx: EditorContext, moves: ReadonlyMap<string, Point>): EditorEffect | null => {
    let doc = ctx.doc;
    let layout = ctx.layout;
    const commands: Command[] = [];
    const contents = new Map<string, readonly string[]>();
    for (const id of moves.keys()) {
      const inside = options.contents?.(ctx.doc, id);
      if (inside) contents.set(id, inside);
    }
    const carried = new Set([...contents.values()].flat());
    const isContainer = (id: string) => contents.has(id);
    const apply = (id: string, to: Point) => {
      if (!doc.nodes.some((n) => n.id === id)) return false;
      const command = move(doc, layout, id, to);
      if (!command) return false;
      doc = command.apply(doc).doc;
      commands.push(command);
      return true;
    };
    for (const [id, to] of moves) {
      if (isContainer(id) && apply(id, to)) layout = options.layout(doc);
    }
    for (const [id, to] of moves) if (!isContainer(id) && !carried.has(id)) apply(id, to);
    return commands.length > 0 ? { command: composite(t('command.move'), commands) } : null;
  };
}

/** Sletter mange elementer (kanter først) med typens enkeltsletning, uden nyt layout imellem. */
export function bulkDelete(remove: ElementDelete) {
  return (ctx: EditorContext, ids: readonly string[]): EditorEffect | null => {
    let doc = ctx.doc;
    const commands: Command[] = [];
    for (const id of edgesFirst(ctx.doc, ids)) {
      if (!existsIn(doc, id)) continue;
      const command = remove(doc, ctx.layout, id);
      if (!command) continue;
      doc = command.apply(doc).doc;
      commands.push(command);
    }
    return commands.length > 0
      ? { command: composite(t('command.delete'), commands), select: null }
      : null;
  };
}

/**
 * Standard for frit placerede typer, hvor en node flyttes alene (ingen
 * rammer): alle positioner sættes i én kommando, og sletning bruger
 * deleteElement for hvert element.
 */
export const freeformBulk = {
  moveElements(ctx: EditorContext, moves: ReadonlyMap<string, Point>): EditorEffect | null {
    const command = moveNodes(ctx.doc, moves, t('command.move'));
    return command ? { command } : null;
  },
  deleteElements: bulkDelete((doc, _layout, id) => deleteElement(doc, id)),
};
