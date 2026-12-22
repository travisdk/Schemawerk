// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setNodeData,
  type Command,
  type DiagramDocument,
  type Point,
  type Rect,
} from '@schemawerk/core';
import {
  containerAt,
  exactPoint,
  moveNodeTo,
  nodePosition,
  pushOutside,
  snap,
} from '@schemawerk/diagram-common';
import { t } from './messages';
import { ancestorsOf, descendantsOf, isZone, zoneOf } from './model';
import { elementRects, zoneRects } from './zones';

/** Den zone et element (eller en zone) med øverste venstre hjørne i `at` ville havne i. */
export function zoneDroppedIn(doc: DiagramDocument, id: string, at: Point): string | null {
  const node = doc.nodes.find((n) => n.id === id);
  const rects = elementRects(doc);
  const own = rects.get(id);
  if (!node || !own) return null;
  const excluded = new Set([id, ...descendantsOf(doc, id).map((n) => n.id)]);
  const candidates = new Map(
    [...rects].filter(([key]) => !excluded.has(key) && isZone(doc.nodes.find((n) => n.id === key))),
  );
  return containerAt({ ...at, width: own.width, height: own.height }, candidates);
}

/** Uden for en zone betyder helt udenfor: intet hænger halvt ind i en zone, det ikke hører til. */
function outsideOthers(doc: DiagramDocument, id: string, zone: string | null, rect: Rect): Point {
  const keep = new Set([id, ...(zone ? [zone, ...ancestorsOf(doc, zone)] : [])]);
  for (const node of descendantsOf(doc, id)) keep.add(node.id);
  const others = [...zoneRects(doc)].filter(([key]) => !keep.has(key)).map(([, r]) => r);
  return exactPoint(pushOutside(rect, others));
}

/** Skifter zone; en zone der bliver tom, bliver stående, hvor den var. */
function rezone(
  doc: DiagramDocument,
  id: string,
  zone: string | null,
  rects: ReadonlyMap<string, Rect>,
): Command[] {
  const node = doc.nodes.find((n) => n.id === id);
  const before = node ? zoneOf(node) : null;
  const old = before ? rects.get(before) : undefined;
  const emptied = !doc.nodes.some((n) => zoneOf(n) === before && n.id !== id);
  const stay = before && old && emptied ? moveNodeTo(doc, before, exactPoint(old)) : null;
  const member = setNodeData(id, 'zone', zone ?? undefined, t('command.move'));
  return stay ? [stay, member] : [member];
}

/** Flytter et element (eller en zone med alt indhold) og opdaterer zonemedlemskabet. */
export function moveElement(doc: DiagramDocument, id: string, to: Point): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  const rects = elementRects(doc);
  const current = rects.get(id);
  if (!node || !current) return null;
  const target = { x: snap(to.x), y: snap(to.y) };
  if (target.x === snap(current.x) && target.y === snap(current.y)) return null;
  const zone = zoneDroppedIn(doc, id, target);
  const before = zoneOf(node);
  const place = outsideOthers(doc, id, zone, { ...current, ...target });
  const dx = place.x - current.x;
  const dy = place.y - current.y;
  const moved = [node, ...(isZone(node) ? descendantsOf(doc, id) : [])];
  const commands: Command[] = [];
  for (const item of moved) {
    const from = isZone(item) ? nodePosition(item) : (rects.get(item.id) ?? nodePosition(item));
    const command = moveNodeTo(doc, item.id, exactPoint({ x: from.x + dx, y: from.y + dy }));
    if (command) commands.push(command);
  }
  if (before !== zone) commands.push(...rezone(doc, id, zone, rects));
  return commands.length > 0
    ? composite(t(isZone(node) ? 'command.moveZone' : 'command.move'), commands)
    : null;
}
