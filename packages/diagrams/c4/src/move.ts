// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite, type Command, type EditorContext, type Point } from '@schemawerk/core';
import { containerAt, moveNodeTo, type Outline } from '@schemawerk/diagram-common';
import { setZone } from './commands';
import { settleFrames } from './frames';
import { t } from './messages';
import { boundariesOf } from './model';

/** Den mindste grænse (på det viste niveau) der indeholder punktet; `exclude` og dens indhold springes over. */
export function boundaryAtPoint(ctx: EditorContext, point: Point, exclude?: string): string | null {
  const frames = new Map<string, Outline>();
  for (const [frameId, rect] of ctx.layout.nodes) {
    if (frameId === exclude || !isFrame(rect.data)) continue;
    if (exclude && boundariesOf(ctx.doc, frameId).includes(exclude)) continue;
    frames.set(frameId, rect);
  }
  return containerAt({ ...point, width: 0, height: 0 }, frames);
}

/** Grænsen midten af elementet ender i, når det står i `point` (øverste venstre hjørne). */
export function boundaryUnder(ctx: EditorContext, id: string, point: Point): string | null {
  const size = ctx.layout.nodes.get(id);
  const center = { x: point.x + (size?.width ?? 0) / 2, y: point.y + (size?.height ?? 0) / 2 };
  return boundaryAtPoint(ctx, center, id);
}

const isFrame = (data: Readonly<Record<string, unknown>>) => data.kind === 'boundary';

/** Flytter et element og lægger det i den grænse, det står i (eller ud af en). */
export function moveElement(ctx: EditorContext, id: string, to: Point): Command | null {
  const move = moveNodeTo(ctx.doc, id, to);
  const zone = setZone(ctx.doc, id, boundaryUnder(ctx, id, to));
  const moved = combine([move, zone]);
  if (!moved) return null;
  // Et medlem kan gøre grænsen større, og så må ikke-medlemmer ikke ligge i den.
  const cleared = settleFrames(moved.apply(ctx.doc).doc);
  return cleared ? combine([moved, cleared]) : moved;
}

function combine(commands: readonly (Command | null)[]): Command | null {
  const list = commands.filter((c): c is Command => c !== null);
  if (list.length === 0) return null;
  return list.length === 1 ? (list[0] ?? null) : composite(t('command.move'), list);
}
