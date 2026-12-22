// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  diamondPath,
  ellipsePath,
  linePath,
  rectPath,
  type DiagramOverview,
} from '@schemawerk/core';
import { relationOverview, UML_THEME } from '@schemawerk/diagram-common';
import { activityNodeData, LANE_STYLE } from './layout';
import { renderActivitySvg } from './svg';

const INK = { light: UML_THEME.light.ink, dark: UML_THEME.dark.ink };
/** Beslutninger er små; en kraftigere farve end kassernes gør dem synlige. */
const STRONG = { light: UML_THEME.light.line, dark: UML_THEME.dark.line };

/** Oversigten: handlinger, start/slut, beslutninger, bjælker, svømmebaner med titelfelt og flows. */
export const activityOverview: DiagramOverview = {
  node(node) {
    const { kind } = activityNodeData(node);
    if (kind === 'lane') {
      const y = node.y + LANE_STYLE.title;
      return [
        { path: rectPath(node), paint: 'frame' },
        { path: linePath(node.x, y, node.x + node.width, y), paint: 'line' },
      ];
    }
    if (kind === 'action') return [{ path: rectPath(node), paint: 'fill' }];
    if (kind === 'decision') return [{ path: diamondPath(node), paint: 'fill', tone: STRONG }];
    if (kind === 'bar') return [{ path: rectPath(node), paint: 'fill', tone: INK }];
    return [{ path: ellipsePath(node), paint: 'fill', tone: INK }];
  },
  edge: relationOverview,
};

/** Typens tegninger uden for lærredet: SVG-eksporten og minikortet. */
export const activityDrawings = { renderSvg: renderActivitySvg, overview: activityOverview };
