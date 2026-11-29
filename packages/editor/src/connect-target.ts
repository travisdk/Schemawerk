// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { NodeLayout, Point } from '@diagrammix/core';

export type ConnectorSide = 'top' | 'right' | 'bottom' | 'left';

export interface ConnectTarget {
  readonly nodeId: string;
  readonly side: ConnectorSide;
  /** Forbindelsespunktet (midt på siden) i diagramkoordinater. */
  readonly point: Point;
}

/** Afstand fra et punkt til et rektangel (0 når punktet er inde i det). */
export function distanceToRect(p: Point, r: NodeLayout): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.width));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.height));
  return Math.hypot(dx, dy);
}

/** Forbindelsespunkterne midt på hver side. */
export function connectorPoints(r: NodeLayout): Record<ConnectorSide, Point> {
  return {
    top: { x: r.x + r.width / 2, y: r.y },
    right: { x: r.x + r.width, y: r.y + r.height / 2 },
    bottom: { x: r.x + r.width / 2, y: r.y + r.height },
    left: { x: r.x, y: r.y + r.height / 2 },
  };
}

/**
 * Finder den node en forbindelse skal ende i, når musen er ved `pointer`:
 * nærmeste node inden for `margin` (inde i en node tæller som afstand 0, og
 * ved indlejrede noder vinder den mindste), blandt dem `accepts` godkender.
 * Returnerer også det nærmeste forbindelsespunkt, der skal lyse op.
 */
export function findConnectTarget(
  nodes: Iterable<NodeLayout>,
  pointer: Point,
  margin: number,
  accepts: (nodeId: string) => boolean,
): ConnectTarget | null {
  const candidates: { node: NodeLayout; distance: number }[] = [];
  for (const node of nodes) {
    if (node.connectable === false) continue;
    const distance = distanceToRect(pointer, node);
    if (distance <= margin) candidates.push({ node, distance });
  }
  candidates.sort(
    (a, b) =>
      a.distance - b.distance || a.node.width * a.node.height - b.node.width * b.node.height,
  );
  const hit = candidates.find((c) => accepts(c.node.id));
  if (!hit) return null;
  let best: ConnectTarget | null = null;
  let bestDistance = Infinity;
  for (const [side, point] of Object.entries(connectorPoints(hit.node)) as [
    ConnectorSide,
    Point,
  ][]) {
    const d = Math.hypot(point.x - pointer.x, point.y - pointer.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = { nodeId: hit.node.id, side, point };
    }
  }
  return best;
}
