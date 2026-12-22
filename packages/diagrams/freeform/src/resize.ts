// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { measureShape } from './measure';
import { isIcon, isLocked, isShape, shapeOf } from './model';

/** Figurer og ikoner kan skaleres, medmindre de er låst; et ikon og en cirkel er kvadratiske. */
export function freeformResizable(_doc: DiagramDocument, node: DiagramNode): Resizable | null {
  if (isLocked(node)) return null;
  if (isIcon(node))
    return {
      axes: 'both',
      square: true,
      fit: (wanted) => ({ width: Math.max(16, wanted.width), height: Math.max(16, wanted.width) }),
    };
  if (!isShape(node)) return null;
  return {
    axes: 'both',
    ...(shapeOf(node) === 'connector' ? { square: true } : {}),
    fit: measuredFit(node, measureShape),
  };
}
