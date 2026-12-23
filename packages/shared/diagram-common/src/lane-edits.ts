// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setNodeData,
  type Command,
  type DiagramDocument,
  type DiagramNode,
  type Point,
  type Rect,
} from '@schemawerk/core';
import { pushOutside } from './container-drop';
import { findFreeSpot } from './free-spot';
import { deleteElement, exactPoint, moveNodeTo, nodePosition } from './freeform';
import { rectsOverlap, snap } from './geometry';
import {
  flip,
  flipPoint,
  laneBoxes,
  laneDroppedIn,
  laneExtra,
  laneOf,
  lanesOf,
  type LaneSpec,
} from './lane-geometry';

/** Den gemte position er banens kant uden den ekstra bredde før indholdet. */
function anchor(spec: LaneSpec, doc: DiagramDocument, lane: DiagramNode, rect: Rect): Point {
  const axis = spec.axis(doc);
  const r = flip(axis, rect);
  return flipPoint(axis, { x: r.x + laneExtra(lane).left, y: r.y });
}

/** En bane flytter sine medlemmer med sig. */
function moveLane(
  spec: LaneSpec,
  doc: DiagramDocument,
  lane: DiagramNode,
  to: Point,
  layout: ReadonlyMap<string, Rect>,
): Command | null {
  const current = layout.get(lane.id);
  if (!current) return null;
  const dx = snap(to.x) - snap(current.x);
  const dy = snap(to.y) - snap(current.y);
  if (dx === 0 && dy === 0) return null;
  const moves = doc.nodes
    .filter((n) => laneOf(n) === lane.id)
    .map((n) => {
      const r = layout.get(n.id);
      return r ? moveNodeTo(doc, n.id, { x: r.x + dx, y: r.y + dy }) : null;
    })
    .filter((c): c is Command => c !== null);
  const stored = anchor(spec, doc, lane, current);
  const self = moveNodeTo(doc, lane.id, { x: stored.x + dx, y: stored.y + dy });
  return composite(spec.labels.moveLane, [...(self ? [self] : []), ...moves]);
}

/** Udenfor en bane betyder helt udenfor: et element hænger aldrig halvt ind i den. */
function outside(spec: LaneSpec, doc: DiagramDocument, id: string, to: Point, size: Rect): Point {
  const rect = { ...to, width: size.width, height: size.height };
  return exactPoint(pushOutside(rect, [...laneBoxes(spec, doc, id).values()]));
}

/** Flytter et element. Baner flytter indholdet med; andre skifter bane efter hvor de slippes. */
export function moveInLanes(
  spec: LaneSpec,
  doc: DiagramDocument,
  id: string,
  to: Point,
  layout: ReadonlyMap<string, Rect>,
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  const current = layout.get(id);
  if (!node || !current) return null;
  if (node.type === spec.laneType) return moveLane(spec, doc, node, to, layout);
  const commands: Command[] = [];
  const snapped = { x: snap(to.x), y: snap(to.y) };
  const after = laneDroppedIn(spec, doc, id, snapped);
  const moved = moveNodeTo(doc, id, after === null ? outside(spec, doc, id, snapped, current) : to);
  if (moved) commands.push(moved);
  const before = laneOf(node);
  if (before !== after) {
    const rect = before ? layout.get(before) : undefined;
    const old = before ? doc.nodes.find((n) => n.id === before) : undefined;
    const keep =
      before && rect && old ? moveNodeTo(doc, before, anchor(spec, doc, old, rect)) : null;
    if (keep) commands.push(keep);
    commands.push(setNodeData(id, 'lane', after ?? undefined, spec.labels.move));
  }
  return commands.length > 0 ? composite(spec.labels.move, commands) : null;
}

/** Sletter et element; slettes en bane, bliver dens indhold stående uden bane. */
export function removeInLanes(spec: LaneSpec, doc: DiagramDocument, id: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (node?.type !== spec.laneType) return deleteElement(doc, id);
  const release = doc.nodes
    .filter((n) => laneOf(n) === id)
    .map((n) => setNodeData(n.id, 'lane', undefined, spec.labels.deleteLane));
  const gone = deleteElement(doc, id);
  return gone ? composite(spec.labels.deleteLane, [...release, gone]) : null;
}

/**
 * Samler banerne til én tabel: de står i rækkefølge efter, hvor deres midte ligger, og hver bane
 * begynder, hvor den forrige slutter. En bane trukket forbi en anden bytter dermed plads med den.
 */
export function tidyLanes(spec: LaneSpec, doc: DiagramDocument): Command | null {
  const axis = spec.axis(doc);
  const shown = laneBoxes(spec, doc);
  const sorted = lanesOf(spec, doc)
    .flatMap((lane) => {
      const rect = shown.get(lane.id);
      return rect ? [{ lane, rect: flip(axis, rect) }] : [];
    })
    .sort((a, b) => a.rect.x + a.rect.width / 2 - (b.rect.x + b.rect.width / 2));
  const first = sorted[0];
  if (!first) return null;
  const commands: Command[] = [];
  let x = first.rect.x;
  for (const { lane, rect } of sorted) {
    const d = Math.round(x - rect.x);
    x += rect.width;
    if (d === 0) continue;
    const shift = flipPoint(axis, { x: d, y: 0 });
    for (const node of doc.nodes) {
      if (node.id !== lane.id && laneOf(node) !== lane.id) continue;
      const p = nodePosition(node);
      const to = exactPoint({ x: p.x + shift.x, y: p.y + shift.y });
      const moved = moveNodeTo(doc, node.id, to);
      if (moved) commands.push(moved);
    }
  }
  return commands.length > 0 ? composite(spec.labels.arrangeLanes, commands) : null;
}

/** Kører en kommando og samler derefter banerne, så ændringen og oprydningen er ét undo-trin. */
export function withTidyLanes(
  spec: LaneSpec,
  doc: DiagramDocument,
  command: Command | null,
): Command | null {
  if (!command) return null;
  const after = tidyLanes(spec, command.apply(doc).doc);
  return after ? composite(command.label, [command, after]) : command;
}

/** Hvor en ny bane lægges: efter de eksisterende, så de danner én tabel; null: ingen baner endnu. */
export function nextLanePlace(
  spec: LaneSpec,
  doc: DiagramDocument,
  shown: ReadonlyMap<string, Rect>,
): Point | null {
  const axis = spec.axis(doc);
  const list = lanesOf(spec, doc)
    .map((l) => shown.get(l.id))
    .filter((r) => r !== undefined)
    .map((r) => flip(axis, r));
  if (list.length === 0) return null;
  return flipPoint(axis, {
    x: Math.max(...list.map((r) => r.x + r.width)),
    y: Math.min(...list.map((r) => r.y)),
  });
}

/**
 * Ændrer en banes bredde (på tværs af banerne): kanterne fra `bounds` gemmes som ekstra luft ud
 * over indholdet. Banen kan ikke blive smallere end sit indhold.
 */
export function resizeLaneOf(
  spec: LaneSpec,
  doc: DiagramDocument,
  id: string,
  bounds: Rect,
): Command | null {
  const axis = spec.axis(doc);
  const lane = lanesOf(spec, doc).find((n) => n.id === id);
  const shown = lane ? laneBoxes(spec, doc).get(id) : undefined;
  if (!lane || !shown) return null;
  const rect = flip(axis, shown);
  const wanted = flip(axis, bounds);
  const extra = laneExtra(lane);
  const left = Math.max(0, snap(rect.x + extra.left - wanted.x));
  const right = Math.max(0, snap(wanted.x + wanted.width - (rect.x + rect.width - extra.right)));
  const commands: Command[] = [];
  if (left !== extra.left)
    commands.push(setNodeData(id, 'padLeft', left || undefined, spec.labels.laneWidth));
  if (right !== extra.right)
    commands.push(setNodeData(id, 'padRight', right || undefined, spec.labels.laneWidth));
  return commands.length > 0 ? composite(spec.labels.laneWidth, commands) : null;
}

/**
 * Flytter de figurer uden bane, som en ny bane ellers ville dække: de er ikke medlemmer og må ikke
 * se sådan ud. `shown` er figurerne (uden banerne), `doc` dokumentet med den nye bane.
 */
export function clearLane(
  spec: LaneSpec,
  doc: DiagramDocument,
  laneId: string,
  shown: ReadonlyMap<string, Rect>,
): Command[] {
  const boxes = laneBoxes(spec, doc);
  const box = boxes.get(laneId);
  if (!box) return [];
  const rects = new Map(shown);
  return doc.nodes.flatMap((node) => {
    const rect = rects.get(node.id);
    if (!rect || laneOf(node) || !rectsOverlap(rect, box)) return [];
    rects.delete(node.id);
    const at = findFreeSpot([...rects.values(), ...boxes.values()], rect, rect);
    rects.set(node.id, { ...rect, ...at });
    return moveNodeTo(doc, node.id, at) ?? [];
  });
}
