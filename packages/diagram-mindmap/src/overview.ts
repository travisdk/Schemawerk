// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { rectPath, type DiagramOverview, type OverviewTone } from '@schemawerk/core';
import { paletteColor, THEME_COLORS } from './constants';
import { branchPath, mindMapEdgeData, mindMapNodeData } from './layout';
import { renderMindMapSvg } from './svg';

const ROOT: OverviewTone = {
  light: THEME_COLORS.light.rootFill,
  dark: THEME_COLORS.dark.rootFill,
};

function toneOf(color: string | null): OverviewTone | undefined {
  const choice = paletteColor(color);
  return choice ? { light: choice.light, dark: choice.dark } : undefined;
}

/** Oversigten: emnerne i grenens farve, roden mørk, og de bløde forgreninger (tykkest ved roden). */
export const mindMapOverview: DiagramOverview = {
  node(node) {
    const data = mindMapNodeData(node);
    const tone = data.variant === 'root' ? ROOT : toneOf(data.color);
    return [{ path: rectPath(node), paint: 'fill', ...(tone ? { tone } : {}) }];
  },
  edge(edge) {
    const data = mindMapEdgeData(edge);
    const tone = toneOf(data.color);
    return {
      path: branchPath(edge.sourcePoint, edge.targetPoint, data.vertical),
      weight: data.depth <= 1 ? 2 : 1,
      ...(tone ? { tone } : {}),
    };
  },
};

/** Typens tegninger uden for lærredet: SVG-eksporten og minikortet. */
export const mindMapDrawings = { renderSvg: renderMindMapSvg, overview: mindMapOverview };
