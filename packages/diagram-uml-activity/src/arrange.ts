// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, Point } from '@schemawerk/core';
import { arrangeLayered, snap } from '@schemawerk/uml-common';
import { LANE_NODE } from './constants';
import { LANE_STYLE, laneOf, measureActivityNode } from './layout';

const GAP = { lanes: 0, inLane: 48 } as const;

/**
 * Forløbet lægges ovenfra og ned (cykler brydes). Er der svømmebaner, får
 * hver bane sin kolonne side om side, og elementerne lægges i deres bane i
 * samme højde som forløbet giver dem.
 */
export function arrangeActivity(doc: DiagramDocument): Map<string, Point> {
  const flow = doc.nodes.filter((n) => n.type !== LANE_NODE);
  const sizes = new Map(flow.map((n) => [n.id, measureActivityNode(n)]));
  const layered = arrangeLayered(
    flow.map((n) => ({
      id: n.id,
      width: sizes.get(n.id)?.width ?? 0,
      height: sizes.get(n.id)?.height ?? 0,
    })),
    doc.edges.map((e) => ({ source: e.source, target: e.target, direction: 'down' as const })),
  );
  const lanes = doc.nodes.filter((n) => n.type === LANE_NODE);
  if (lanes.length === 0) return layered;

  // Rækker ud fra den lagdelte højde; kolonner = baner (og til sidst elementer uden bane).
  const columns = [...lanes.map((l) => l.id), null];
  const rows = [...new Set([...layered.values()].map((p) => p.y))].sort((a, b) => a - b);
  const rowHeight = new Map<number, number>();
  for (const n of flow) {
    const y = layered.get(n.id)?.y ?? 0;
    rowHeight.set(y, Math.max(rowHeight.get(y) ?? 0, sizes.get(n.id)?.height ?? 0));
  }
  const rowTop = new Map<number, number>();
  let y = 0;
  for (const r of rows) {
    rowTop.set(r, y);
    y += (rowHeight.get(r) ?? 0) + 64;
  }

  const positions = new Map<string, Point>();
  let x = 0;
  for (const column of columns) {
    const members = flow.filter(
      (n) => laneOf(n) === column || (column === null && !lanes.some((l) => l.id === laneOf(n))),
    );
    if (members.length === 0 && column === null) continue;
    // Bredeste række i kolonnen bestemmer bredden.
    const byRow = new Map<number, typeof members>();
    for (const n of members) {
      const r = layered.get(n.id)?.y ?? 0;
      byRow.set(r, [...(byRow.get(r) ?? []), n]);
    }
    const rowWidths = [...byRow.values()].map(
      (ns) =>
        ns.reduce((sum, n) => sum + (sizes.get(n.id)?.width ?? 0), 0) +
        GAP.inLane * (ns.length - 1),
    );
    const width = Math.max(LANE_STYLE.emptyWidth - 2 * LANE_STYLE.padding, ...rowWidths);
    const left = x + LANE_STYLE.padding;
    for (const [r, ns] of byRow) {
      const total =
        ns.reduce((sum, n) => sum + (sizes.get(n.id)?.width ?? 0), 0) +
        GAP.inLane * (ns.length - 1);
      let cx = left + (width - total) / 2;
      const top = rowTop.get(r) ?? 0;
      for (const n of [...ns].sort(
        (a, b) => (layered.get(a.id)?.x ?? 0) - (layered.get(b.id)?.x ?? 0),
      )) {
        const s = sizes.get(n.id);
        if (!s) continue;
        positions.set(n.id, {
          x: snap(cx),
          y: snap(top + ((rowHeight.get(r) ?? 0) - s.height) / 2),
        });
        cx += s.width + GAP.inLane;
      }
    }
    if (column)
      positions.set(column, { x: snap(x), y: snap(-LANE_STYLE.padding - LANE_STYLE.title) });
    x += width + 2 * LANE_STYLE.padding + GAP.lanes;
  }
  return positions;
}
