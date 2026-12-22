// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { diamondPath, ellipsePath, rectPath, type DiagramOverview } from '@schemawerk/core';

/** Minikortet: figurer som kasser, romber og ellipser, ikoner som kasser, og linjerne som de er tegnet. */
export const freeformOverview: DiagramOverview = {
  node(node) {
    if (node.data.kind === 'point') return [];
    const shape = node.data.shape;
    if (shape === 'decision') return [{ path: diamondPath(node), paint: 'fill' }];
    if (shape === 'terminator' || shape === 'connector' || shape === 'ellipse')
      return [{ path: ellipsePath(node), paint: 'fill' }];
    return [{ path: rectPath(node), paint: 'fill' }];
  },
  edge(edge) {
    const samples = edge.data.samples as readonly { x: number; y: number }[] | undefined;
    if (!samples || samples.length < 2) return null;
    const path = samples
      .map(
        (p, i) => `${i === 0 ? 'M' : 'L'}${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}`,
      )
      .join('');
    return { path, dashed: edge.data.dash !== 'solid' };
  },
};
