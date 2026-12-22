// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { STATE_NODE } from './constants';
import { stateTree } from './hierarchy';
import { measureStateNode } from './layout';

/** Almindelige tilstande kan skaleres; en sammensat tilstand følger sit indhold. */
export function stateResizable(doc: DiagramDocument, node: DiagramNode): Resizable | null {
  if (node.type !== STATE_NODE || (stateTree(doc).children.get(node.id)?.length ?? 0) > 0)
    return null;
  return { axes: 'both', fit: measuredFit(node, measureStateNode) };
}
