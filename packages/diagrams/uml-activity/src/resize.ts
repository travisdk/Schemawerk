// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { ACTION_NODE } from './constants';
import { measureActivityNode } from './layout';

/** Handlinger kan skaleres; baner har deres egne kanter, og symbolerne har fast størrelse. */
export function activityResizable(_doc: DiagramDocument, node: DiagramNode): Resizable | null {
  if (node.type !== ACTION_NODE) return null;
  return { axes: 'both', fit: measuredFit(node, measureActivityNode) };
}
