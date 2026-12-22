// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, Rect } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { ACTOR_NODE, SYSTEM_NODE, USECASE_NODE } from './constants';
import { measureUseCaseNode, systemPadding } from './layout';

const PADS = ['padLeft', 'padRight', 'padTop', 'padBottom'];

/** En systemgrænse kan gøres større end sit indhold: luften gemmes pr. side. */
function systemResizable(system: DiagramNode): Resizable {
  return {
    axes: 'both',
    keys: PADS,
    fit: (wanted) => wanted,
    patch(bounds: Rect, shown: Rect) {
      const extra = systemPadding(system);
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

/** Use cases, aktører og systemgrænser kan skaleres. */
export function useCaseResizable(_doc: DiagramDocument, node: DiagramNode): Resizable | null {
  if (node.type === SYSTEM_NODE) return systemResizable(node);
  if (node.type !== USECASE_NODE && node.type !== ACTOR_NODE) return null;
  return { axes: 'both', fit: measuredFit(node, measureUseCaseNode) };
}
