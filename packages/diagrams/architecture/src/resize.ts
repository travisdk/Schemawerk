// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, Rect } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { JUNCTION_NODE, ZONE_NODE } from './constants';
import { measureComponent } from './measure';
import { zonePadding } from './zones';

const PADS = ['padLeft', 'padRight', 'padTop', 'padBottom'];

/** En zone kan gøres større end sit indhold: luften gemmes pr. side. */
function zoneResizable(zone: DiagramNode): Resizable {
  return {
    axes: 'both',
    keys: PADS,
    fit: (wanted) => wanted,
    patch(bounds: Rect, shown: Rect) {
      const extra = zonePadding(zone);
      const content = {
        left: shown.x + extra.left,
        right: shown.x + shown.width - extra.right,
        top: shown.y + extra.top,
        bottom: shown.y + shown.height - extra.bottom,
      };
      const pad = (value: number) => (value > 0.5 ? Math.round(value) : undefined);
      return {
        padLeft: pad(content.left - bounds.x),
        padRight: pad(bounds.x + bounds.width - content.right),
        padTop: pad(content.top - bounds.y),
        padBottom: pad(bounds.y + bounds.height - content.bottom),
      };
    },
  };
}

/** Komponenter, personer og zoner kan skaleres. */
export function architectureResizable(_doc: DiagramDocument, node: DiagramNode): Resizable | null {
  if (node.type === ZONE_NODE) return zoneResizable(node);
  if (node.type === JUNCTION_NODE) return null;
  return { axes: 'both', fit: measuredFit(node, measureComponent) };
}
