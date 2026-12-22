// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { measureShape } from './measure';
import { isShape, shapeOf } from './model';

/** Figurer kan skaleres; en forbinder er rund. Baner har deres egne kanter. */
export function flowchartResizable(_doc: DiagramDocument, node: DiagramNode): Resizable | null {
  if (!isShape(node)) return null;
  return {
    axes: 'both',
    ...(shapeOf(node) === 'connector' ? { square: true } : {}),
    fit: measuredFit(node, measureShape),
  };
}
