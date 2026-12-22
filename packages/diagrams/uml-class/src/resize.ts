// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { CLASS_NODE, NOTE_NODE } from './constants';
import { measureNode } from './layout';

/** Klasser kan gøres bredere (højden følger medlemmerne); noter kan skaleres frit. */
export function classResizable(_doc: DiagramDocument, node: DiagramNode): Resizable | null {
  if (node.type !== CLASS_NODE && node.type !== NOTE_NODE) return null;
  return { axes: node.type === NOTE_NODE ? 'both' : 'width', fit: measuredFit(node, measureNode) };
}
