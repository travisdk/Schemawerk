// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite, type Command } from './commands';
import {
  matchesKey,
  type DiagramType,
  type EditorContext,
  type EditorEffect,
  type LayoutResult,
  type Point,
} from './diagram-type';
import type { DiagramDocument } from './model';

/**
 * Flytning og sletning af mange elementer på én gang. Har diagramtypen sin
 * egen `moveElements`/`deleteElements`, bruges den (ét layout i alt). Ellers
 * bruges standardimplementeringen: typens enkeltflytning eller Delete-tast
 * for hvert element, hver gang på resultatet af den forrige, med et nyt layout
 * imellem. Begge giver én kommando, altså ét undo-trin.
 */

export type Relayout = (doc: DiagramDocument) => LayoutResult;

type BulkType = Pick<
  DiagramType<unknown, unknown>,
  'moveNode' | 'moveElements' | 'deleteElements' | 'keyboard'
>;

/** Findes en node eller kant med id'et i dokumentet? */
export const existsIn = (doc: DiagramDocument, id: string) =>
  doc.nodes.some((n) => n.id === id) || doc.edges.some((e) => e.id === id);

/**
 * Kører en effekt for hvert element, hver gang på resultatet af den forrige
 * (med elementet som markering og et nyt layout), og samler kommandoerne til
 * én. Elementer der ikke længere findes, springes over.
 */
export function combineEffects(
  ctx: EditorContext,
  relayout: Relayout,
  ids: readonly string[],
  run: (ctx: EditorContext, id: string) => EditorEffect | null,
  label: string,
): { command: Command; doc: DiagramDocument } | null {
  let current: EditorContext = ctx;
  const commands: Command[] = [];
  for (const id of ids) {
    if (!existsIn(current.doc, id)) continue; // fx en kant der forsvandt med sin node
    const effect = run({ ...current, selection: id }, id);
    if (!effect?.command) continue;
    const doc = effect.command.apply(current.doc).doc;
    current = { ...current, doc, layout: relayout(doc) };
    commands.push(effect.command);
  }
  return commands.length > 0 ? { command: composite(label, commands), doc: current.doc } : null;
}

/** Flytter noderne (øverste venstre hjørne pr. id) som én kommando. */
export function moveElements(
  type: BulkType,
  ctx: EditorContext,
  moves: ReadonlyMap<string, Point>,
  relayout: Relayout,
  label: string,
): EditorEffect | null {
  if (moves.size === 0) return null;
  if (type.moveElements) return type.moveElements(ctx, moves);
  const moveNode = type.moveNode?.bind(type);
  if (!moveNode) return null;
  const combined = combineEffects(
    ctx,
    relayout,
    [...moves.keys()],
    (c, id) => {
      const to = moves.get(id);
      return to ? moveNode(c, id, to) : null;
    },
    label,
  );
  return combined ? { command: combined.command } : null;
}

const DELETE_KEY = { key: 'Delete', shift: false, mod: false, alt: false };

/** Sletter elementerne (noder og kanter) som én kommando; markeringen ryddes. */
export function deleteElements(
  type: BulkType,
  ctx: EditorContext,
  ids: readonly string[],
  relayout: Relayout,
  label: string,
): EditorEffect | null {
  if (ids.length === 0) return null;
  if (type.deleteElements) return type.deleteElements(ctx, ids);
  const binding = type.keyboard.find((b) => matchesKey(b, DELETE_KEY));
  if (!binding) return null;
  const combined = combineEffects(ctx, relayout, edgesFirst(ctx.doc, ids), binding.run, label);
  return combined ? { command: combined.command, select: null } : null;
}

/** Kanter før noder, så en kant der forsvinder med sin node ikke slettes to gange. */
export function edgesFirst(doc: DiagramDocument, ids: readonly string[]): string[] {
  const nodes = new Set(doc.nodes.map((n) => n.id));
  return [...ids.filter((id) => !nodes.has(id)), ...ids.filter((id) => nodes.has(id))];
}
