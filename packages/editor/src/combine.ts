// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  type Command,
  type DiagramDocument,
  type EditorContext,
  type EditorEffect,
  type LayoutResult,
  type Rect,
} from '@schemawerk/core';

export interface CombineBase {
  readonly doc: DiagramDocument;
  readonly layout: LayoutResult;
  readonly connectionKind: string | null;
  readonly viewport?: Rect | null;
}

/**
 * Fjerner noder der alligevel flytter med en anden af de givne noder (fx en
 * undertilstand når dens ramme også er markeret), så de ikke flyttes to gange.
 */
export function independentIds(
  type: { movesAlong?(doc: DiagramDocument, nodeId: string): readonly string[] },
  doc: DiagramDocument,
  ids: readonly string[],
): string[] {
  if (!type.movesAlong) return [...ids];
  const carried = new Set<string>();
  for (const id of ids) for (const other of type.movesAlong(doc, id)) carried.add(other);
  return ids.filter((id) => !carried.has(id));
}

/** Findes en node eller kant med id'et i dokumentet? */
export const existsIn = (doc: DiagramDocument, id: string) =>
  doc.nodes.some((n) => n.id === id) || doc.edges.some((e) => e.id === id);

/**
 * Kører en effekt for hvert element, hver gang på resultatet af den forrige
 * (med elementet som markering), og samler kommandoerne til ét undo-trin.
 */
export function combineEffects(
  base: CombineBase,
  relayout: (doc: DiagramDocument) => LayoutResult,
  ids: readonly string[],
  run: (ctx: EditorContext, id: string) => EditorEffect | null,
  label: string,
): { command: Command; doc: DiagramDocument } | null {
  let doc = base.doc;
  let layout = base.layout;
  const commands: Command[] = [];
  for (const id of ids) {
    if (!existsIn(doc, id)) continue; // fx en kant der forsvandt med sin node
    const ctx: EditorContext = {
      doc,
      layout,
      selection: id,
      connectionKind: base.connectionKind,
      ...(base.viewport ? { viewport: base.viewport } : {}),
    };
    const effect = run(ctx, id);
    if (!effect?.command) continue;
    try {
      doc = effect.command.apply(doc).doc;
      layout = relayout(doc);
      commands.push(effect.command);
    } catch {
      // Elementet kunne ikke behandles; de øvrige fortsætter.
    }
  }
  return commands.length > 0 ? { command: composite(label, commands), doc } : null;
}
