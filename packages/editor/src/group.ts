// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  EditorContext,
  KeyBinding,
  LayoutResult,
  Point,
} from '@schemawerk/core';

/** Hjælpere til at flytte en flervalgsmarkering samlet (træk og piletaster). */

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

/** De givne noders nuværende position (øverste venstre hjørne) i layoutet. */
export function originsOf(layout: LayoutResult, ids: readonly string[]): Map<string, Point> {
  const result = new Map<string, Point>();
  for (const id of ids) {
    const item = layout.nodes.get(id);
    if (item) result.set(id, { x: item.x, y: item.y });
  }
  return result;
}

/** Hver node flyttet (dx, dy) fra sin startposition. */
export function shifted(origin: ReadonlyMap<string, Point>, dx: number, dy: number) {
  const result = new Map<string, Point>();
  for (const [id, p] of origin) result.set(id, { x: p.x + dx, y: p.y + dy });
  return result;
}

/**
 * Hvor langt en piletast flytter: tasten prøves på den første node, og
 * forskydningen i layoutet bruges så for hele markeringen (samme som et træk).
 * null hvis tasten ikke flytter noden.
 */
export function nudgeOffset(
  binding: KeyBinding,
  ctx: EditorContext,
  probe: string,
  relayout: (doc: DiagramDocument) => LayoutResult,
): Point | null {
  const effect = binding.run({ ...ctx, selection: probe });
  const before = ctx.layout.nodes.get(probe);
  if (!effect?.command || !before) return null;
  const after = relayout(effect.command.apply(ctx.doc).doc).nodes.get(probe);
  if (!after || (after.x === before.x && after.y === before.y)) return null;
  return { x: after.x - before.x, y: after.y - before.y };
}
