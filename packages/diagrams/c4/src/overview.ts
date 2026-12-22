// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { rectPath, type DiagramOverview } from '@schemawerk/core';
import { relationOverview } from '@schemawerk/diagram-common';
import { c4NodeData } from './layout';

/** Oversigten: grænser som rammer, elementer som kasser og forbindelsernes linjer. */
export const c4Overview: DiagramOverview = {
  node(node) {
    const data = c4NodeData(node);
    if (data.kind === 'legend') return [];
    if (data.kind === 'boundary') return [{ path: rectPath(node), paint: 'frame' }];
    return [{ path: rectPath(node), paint: 'fill' }];
  },
  edge: relationOverview,
};
