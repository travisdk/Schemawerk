// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { rectPath, type DiagramOverview } from '@schemawerk/core';
import { relationOverview } from '@schemawerk/diagram-common';
import { archNodeData } from './layout';

/** Oversigten: zoner som rammer, elementer som afrundede kasser og forbindelsernes linjer. */
export const architectureOverview: DiagramOverview = {
  node(node) {
    const { kind } = archNodeData(node);
    if (kind === 'zone') return [{ path: rectPath(node), paint: 'frame' }];
    return [{ path: rectPath(node), paint: 'fill' }];
  },
  edge: relationOverview,
};
