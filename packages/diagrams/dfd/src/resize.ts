// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { measuredFit, type Resizable } from '@schemawerk/diagram-common';
import { PROCESS_NODE } from './constants';
import { measureElement } from './measure';
import { notationOf } from './notation';

/** Processer, datalagre og eksterne enheder kan skaleres; en proces-cirkel forbliver rund. */
export function dfdResizable(doc: DiagramDocument, node: DiagramNode): Resizable {
  const notation = notationOf(doc);
  return {
    axes: 'both',
    square: node.type === PROCESS_NODE && notation === 'yourdon',
    fit: measuredFit(node, (n, measure) =>
      measureElement(n.type, n.text, notation, measure, n.data),
    ),
  };
}
