// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  diamondPath,
  ellipsePath,
  linePath,
  rectPath,
  type DiagramOverview,
} from '@schemawerk/core';
import { relationOverview, UML_THEME } from '@schemawerk/diagram-common';
import { stateNodeData } from './layout';
import { renderStateSvg } from './svg';

const INK = { light: UML_THEME.light.ink, dark: UML_THEME.dark.ink };
/** Valgknuder er små; en kraftigere farve end kassernes gør dem synlige. */
const STRONG = { light: UML_THEME.light.line, dark: UML_THEME.dark.line };

/** Oversigten: tilstande, pseudotilstande, sammensatte tilstande som rammer med hoved, og overgange. */
export const stateOverview: DiagramOverview = {
  node(node) {
    const data = stateNodeData(node);
    if (data.kind === 'initial' || data.kind === 'final')
      return [{ path: ellipsePath(node), paint: 'fill', tone: INK }];
    if (data.kind === 'choice') return [{ path: diamondPath(node), paint: 'fill', tone: STRONG }];
    if (data.header === undefined) return [{ path: rectPath(node), paint: 'fill' }];
    const y = node.y + data.header;
    return [
      { path: rectPath(node), paint: 'frame' },
      { path: linePath(node.x, y, node.x + node.width, y), paint: 'line' },
    ];
  },
  edge: relationOverview,
};

/** Typens tegninger uden for lærredet: SVG-eksporten og minikortet. */
export const stateDrawings = { renderSvg: renderStateSvg, overview: stateOverview };
