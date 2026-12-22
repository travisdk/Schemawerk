// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  setNodeData,
  type Command,
  type DiagramDocument,
  type DiagramFragment,
  type LayoutResult,
  type Point,
  type Rect,
  type TextMeasurer,
} from '@schemawerk/core';
import {
  arrangeLayered,
  copyElements,
  deleteElement,
  moveNodeTo,
  nodePosition,
  snap,
} from '@schemawerk/diagram-common';
import { STATE_NODE } from './constants';
import { descendantsOf, hasChildren, PARENT_KEY, stateTree } from './hierarchy';
import { shiftOutOfFrames } from './frames';
import { COMPOSITE_STYLE, compositeHeader, layoutStateDiagram, measureStateNode } from './layout';
import { t } from './messages';

function contains(rect: Rect, p: Point): boolean {
  return (
    p.x >= rect.x && p.x <= rect.x + rect.width && p.y >= rect.y && p.y <= rect.y + rect.height
  );
}

/**
 * Den inderste tilstand der indeholder punktet (dens nuværende ramme), men
 * aldrig noden selv eller noget af dens eget indhold.
 */
export function containerAt(
  doc: DiagramDocument,
  layout: LayoutResult,
  point: Point,
  moving?: string,
): string | null {
  const tree = stateTree(doc);
  const excluded = new Set(moving ? [moving, ...descendantsOf(tree, moving)] : []);
  let best: { id: string; area: number } | null = null;
  for (const node of doc.nodes) {
    if (node.type !== STATE_NODE || excluded.has(node.id)) continue;
    const rect = layout.nodes.get(node.id);
    if (!rect || !contains(rect, point)) continue;
    const area = rect.width * rect.height;
    if (!best || area < best.area) best = { id: node.id, area };
  }
  return best?.id ?? null;
}

/** Hvor det første indhold lægges i en tilstand uden indhold: lige under hovedet. */
export function firstChildSpot(layout: LayoutResult, parentId: string): Point | null {
  const rect = layout.nodes.get(parentId);
  if (!rect) return null;
  return {
    x: rect.x + COMPOSITE_STYLE.padding,
    y: rect.y + compositeHeader(rect.height) + COMPOSITE_STYLE.padding,
  };
}

/** Den ramme en node lander i, hvis dens øverste venstre hjørne flyttes til `to`. */
export function landingContainer(
  doc: DiagramDocument,
  layout: LayoutResult,
  id: string,
  to: Point,
): string | null {
  const current = layout.nodes.get(id);
  if (!current) return null;
  const center = { x: snap(to.x) + current.width / 2, y: snap(to.y) + current.height / 2 };
  return containerAt(doc, layout, center, id);
}

/**
 * Flytter et element. En sammensat tilstand flytter sit indhold med. Et
 * element hvis midte slippes inde i en tilstand, bliver en del af den (den
 * inderste); slippes det uden for sin ramme, forlader det den. Slippes det i
 * en tilstand uden indhold, lægges det lige under dens hoved.
 */
export function moveStateElement(
  doc: DiagramDocument,
  layout: LayoutResult,
  id: string,
  to: Point,
): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  const current = layout.nodes.get(id);
  if (!node || !current) return null;
  const tree = stateTree(doc);
  const before = tree.parent.get(id) ?? null;
  const after = landingContainer(doc, layout, id, to);

  let dx = snap(to.x) - snap(current.x);
  let dy = snap(to.y) - snap(current.y);
  const commands: Command[] = [];
  if (before !== after) {
    // En ramme der bliver tom, bliver stående hvor den var.
    if (before && (tree.children.get(before)?.length ?? 0) === 1) {
      const old = layout.nodes.get(before);
      const keep = old ? moveNodeTo(doc, before, { x: old.x, y: old.y }) : null;
      if (keep) commands.push(keep);
    }
    if (after && !hasChildren(tree, after)) {
      const spot = firstChildSpot(layout, after);
      if (spot) {
        dx = snap(spot.x) - snap(current.x);
        dy = snap(spot.y) - snap(current.y);
      }
    }
    commands.push(setNodeData(id, PARENT_KEY, after ?? undefined, t('command.move')));
  }
  if (dx !== 0 || dy !== 0) {
    // Hænger elementet halvt ind i en ramme, det ikke er medlem af, lægges det helt udenfor.
    const shift = shiftOutOfFrames(layout, tree, id, after, {
      x: snap(current.x) + dx,
      y: snap(current.y) + dy,
      width: current.width,
      height: current.height,
    });
    dx += shift.x;
    dy += shift.y;
    const inner = descendantsOf(tree, id);
    // Rammens egen position følger med (den bruges, hvis den senere bliver tom).
    const self = moveNodeTo(doc, id, {
      x: (inner.length > 0 ? snap(current.x) : nodePosition(node).x) + dx,
      y: (inner.length > 0 ? snap(current.y) : nodePosition(node).y) + dy,
    });
    if (self) commands.push(self);
    for (const childId of inner) {
      const child = doc.nodes.find((n) => n.id === childId);
      if (!child) continue;
      const p = nodePosition(child);
      const moved = moveNodeTo(doc, childId, { x: p.x + dx, y: p.y + dy });
      if (moved) commands.push(moved);
    }
  }
  return commands.length > 0 ? composite(t('command.move'), commands) : null;
}

/** Sletter et element; en sammensat tilstand slettes med alt sit indhold. */
export function deleteStateElement(
  doc: DiagramDocument,
  layout: LayoutResult,
  id: string,
): Command | null {
  if (!doc.nodes.some((n) => n.id === id)) return deleteElement(doc, id);
  const tree = stateTree(doc);
  const ids = [id, ...descendantsOf(tree, id)];
  const commands: Command[] = [];
  // En ramme der bliver tom, bliver stående hvor den var.
  const parent = tree.parent.get(id) ?? null;
  if (parent && (tree.children.get(parent)?.length ?? 0) === 1) {
    const old = layout.nodes.get(parent);
    const keep = old ? moveNodeTo(doc, parent, { x: old.x, y: old.y }) : null;
    if (keep) commands.push(keep);
  }
  let current = doc;
  for (const nodeId of [...ids].reverse()) {
    const command = deleteElement(current, nodeId);
    if (!command) continue;
    current = command.apply(current).doc;
    commands.push(command);
  }
  return commands.length > 0
    ? composite(ids.length > 1 ? t('command.deleteWithContents') : t('command.delete'), commands)
    : null;
}

/**
 * Kopiér: en sammensat tilstand tages med sit indhold, og dens gemte position
 * sættes til rammens, så kopien står rigtigt.
 */
export function copyStates(doc: DiagramDocument, ids: readonly string[]): DiagramFragment | null {
  const tree = stateTree(doc);
  const all = new Set(ids);
  for (const id of ids) for (const d of descendantsOf(tree, id)) all.add(d);
  const fragment = copyElements(
    doc,
    doc.nodes.filter((n) => all.has(n.id)).map((n) => n.id),
  );
  if (!fragment) return null;
  const layout = layoutStateDiagram(doc);
  return {
    ...fragment,
    nodes: fragment.nodes.map((n) => {
      const rect = hasChildren(tree, n.id) ? layout.nodes.get(n.id) : undefined;
      return rect ? { ...n, data: { ...n.data, x: snap(rect.x), y: snap(rect.y) } } : n;
    }),
  };
}

/**
 * Auto-arrangering niveau for niveau: indholdet i hver sammensat tilstand
 * arrangeres for sig, og tilstanden arrangeres derefter som én blok sammen
 * med sine søskende. Forbindelser på tværs af niveauer trækker i de blokke,
 * der indeholder deres ender. Returnerer positioner for alle noder.
 */
export function arrangeStates(
  doc: DiagramDocument,
  measure?: TextMeasurer,
  /** Kendte størrelser (uden indhold), fx fra et layout målt med de rigtige skrifter. */
  sizeOf?: (id: string) => { width: number; height: number } | null,
): Map<string, Point> {
  const tree = stateTree(doc);
  const header = new Map(
    doc.nodes.map((n) => [n.id, sizeOf?.(n.id) ?? measureStateNode(n, measure)]),
  );
  const pad = COMPOSITE_STYLE.padding;

  /** Den af `container`s børn der indeholder noden (eller null). */
  const itemUnder = (container: string | null, id: string): string | null => {
    let cur: string | null = id;
    while (cur) {
      const p: string | null = tree.parent.get(cur) ?? null;
      if (p === container) return cur;
      cur = p;
    }
    return null;
  };

  const level = (
    container: string | null,
  ): { positions: Map<string, Point>; width: number; height: number } => {
    const items = tree.children.get(container) ?? [];
    const inner = new Map<string, { positions: Map<string, Point>; width: number }>();
    const sizes = items.map((n) => {
      const own = header.get(n.id) ?? { width: 0, height: 0 };
      if (!hasChildren(tree, n.id)) return { id: n.id, width: own.width, height: own.height };
      const sub = level(n.id);
      inner.set(n.id, sub);
      return {
        id: n.id,
        width: Math.max(own.width, sub.width + 2 * pad),
        height: compositeHeader(own.height) + sub.height + 2 * pad,
      };
    });
    const edges = doc.edges.flatMap((e) => {
      const source = itemUnder(container, e.source);
      const target = itemUnder(container, e.target);
      return source && target && source !== target
        ? [{ source, target, direction: 'down' as const }]
        : [];
    });
    const placed = arrangeLayered(sizes, edges);
    const size = new Map(sizes.map((s) => [s.id, s]));
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [id, p] of placed) {
      const s = size.get(id);
      if (!s) continue;
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + s.width);
      maxY = Math.max(maxY, p.y + s.height);
    }
    const positions = new Map<string, Point>();
    if (placed.size === 0) return { positions, width: 0, height: 0 };
    for (const [id, p] of placed) {
      const at = { x: p.x - minX, y: p.y - minY };
      positions.set(id, at);
      const sub = inner.get(id);
      if (!sub) continue;
      const top = compositeHeader(header.get(id)?.height ?? 0);
      for (const [childId, c] of sub.positions) {
        positions.set(childId, { x: at.x + pad + c.x, y: at.y + top + pad + c.y });
      }
    }
    return { positions, width: maxX - minX, height: maxY - minY };
  };

  const result = level(null).positions;
  for (const [id, p] of result) result.set(id, { x: snap(p.x), y: snap(p.y) });
  return result;
}
