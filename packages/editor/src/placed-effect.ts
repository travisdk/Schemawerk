// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  type DiagramAction,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import type { EditorState } from './store';

/**
 * Effekten af en oprettelseshandling, hvor den nye node flyttes, så dens midte står ved `point`
 * (ét undo-trin; redigering af den nye node bevares).
 */
export function placedEffect(
  state: EditorState,
  action: DiagramAction,
  ctx: EditorContext,
  point: Point,
): EditorEffect | null {
  const effect = action.run(ctx);
  const id = effect?.select;
  if (!effect?.command || !id || !state.type.moveNode) return effect;
  try {
    const doc = effect.command.apply(ctx.doc).doc;
    const layout = state.type.layout(doc, { measureText: state.measure, scope: state.scope });
    const box = layout.nodes.get(id);
    const move = box
      ? state.type.moveNode({ ...ctx, doc, layout, selection: id }, id, {
          x: point.x - box.width / 2,
          y: point.y - box.height / 2,
        })
      : null;
    if (!move?.command) return effect;
    return { ...effect, command: composite(effect.command.label, [effect.command, move.command]) };
  } catch {
    // Placeringen mislykkedes; elementet oprettes, hvor handlingen selv lægger det.
    return effect;
  }
}
