// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  diamondPath,
  ellipsePath,
  linePath,
  rectPath,
  type DiagramOverview,
} from '@schemawerk/core';
import { relationOverview, UML_THEME } from '@schemawerk/diagram-common';
import { LANE_STYLE } from './constants';

const STRONG = { light: UML_THEME.light.line, dark: UML_THEME.dark.line };

/** Minikortet: figurerne som kasser, romber og ellipser, baner med titelfelt, og pilene. */
export const flowchartOverview: DiagramOverview = {
  node(node) {
    if (node.data.kind === 'lane') {
      const rows = node.data.axis === 'rows';
      const at = rows ? node.x + LANE_STYLE.title : node.y + LANE_STYLE.title;
      const divider = rows
        ? linePath(at, node.y, at, node.y + node.height)
        : linePath(node.x, at, node.x + node.width, at);
      return [
        { path: rectPath(node), paint: 'frame' },
        { path: divider, paint: 'line' },
      ];
    }
    const shape = node.data.shape;
    if (shape === 'decision') return [{ path: diamondPath(node), paint: 'fill', tone: STRONG }];
    if (shape === 'terminator' || shape === 'connector' || shape === 'ellipse')
      return [{ path: ellipsePath(node), paint: 'fill' }];
    return [{ path: rectPath(node), paint: 'fill' }];
  },
  edge: relationOverview,
};
