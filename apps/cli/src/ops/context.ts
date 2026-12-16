// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  CommandError,
  type Command,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import { typeById, UserError, type LogicType } from '../types';

/** Et dokument sammen med dets diagramtype; alle redigeringer går gennem typens kommandoer. */
export interface Workspace {
  readonly type: LogicType;
  readonly doc: DiagramDocument;
}

export function workspaceOf(doc: DiagramDocument): Workspace {
  return { type: typeById(doc.diagramType), doc };
}

/** Et sted at placere nyt: en lille synlig firkant, hvis midte er punktet. */
const viewportAt = (at: Point) => ({ x: at.x - 1, y: at.y - 1, width: 2, height: 2 });

export function contextOf(
  { type, doc }: Workspace,
  selection: string | null = null,
  at?: Point,
  scope: string | null = null,
): EditorContext {
  return {
    doc,
    layout: type.layout(doc, { scope }),
    selection,
    scope,
    ...(at ? { viewport: viewportAt(at) } : {}),
  };
}

/** Kører en kommando; reglerne i kommandoerne bliver til forståelige fejl. */
export function applyCommand(
  doc: DiagramDocument,
  command: Command,
  what: string,
): DiagramDocument {
  try {
    return command.apply(doc).doc;
  } catch (error) {
    if (error instanceof CommandError) throw new UserError(`${what}: ${error.message}`);
    throw error;
  }
}

export function applyEffect(
  doc: DiagramDocument,
  effect: EditorEffect | null,
  what: string,
): DiagramDocument {
  return effect?.command ? applyCommand(doc, effect.command, what) : doc;
}

export const nodeIds = (doc: DiagramDocument) => new Set(doc.nodes.map((n) => n.id));
export const edgeIds = (doc: DiagramDocument) => new Set(doc.edges.map((e) => e.id));

/** Id'er i `after` der ikke fandtes i `before`. */
export const added = (before: ReadonlySet<string>, after: Iterable<string>) =>
  [...after].filter((id) => !before.has(id));

export function describeIds(doc: DiagramDocument, limit = 12): string {
  const ids = [...doc.nodes.map((n) => n.id), ...doc.edges.map((e) => e.id)];
  return ids.slice(0, limit).join(', ') + (ids.length > limit ? ', …' : '');
}
