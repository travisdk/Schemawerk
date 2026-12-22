// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { ENTITY_NODE } from './constants';
import { measureEntity } from './layout';

/** Tabeller kan gøres bredere; højden følger kolonnerne. */
export function entityResizable(_doc: DiagramDocument, node: DiagramNode): Resizable | null {
  if (node.type !== ENTITY_NODE) return null;
  return { axes: 'width', fit: measuredFit(node, measureEntity) };
}
