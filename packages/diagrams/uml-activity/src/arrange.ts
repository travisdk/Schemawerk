// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, Point } from '@schemawerk/core';
import { arrangeLayered } from '@schemawerk/diagram-common';
import { LANE_NODE } from './constants';
import { activityLanes, measureActivityNode } from './layout';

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
  const hasLanes = doc.nodes.some((n) => n.type === LANE_NODE);
  return hasLanes ? activityLanes.arrange(doc, layered, 'columns') : layered;
}
