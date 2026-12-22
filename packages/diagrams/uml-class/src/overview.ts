// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { rectPath, type DiagramOverview, type NodeLayout } from '@schemawerk/core';
import { relationOverview, UML_THEME } from '@schemawerk/diagram-common';
import { renderClassDiagramSvg } from './svg';

const NOTE = { light: UML_THEME.light.noteLine, dark: UML_THEME.dark.noteLine };

/** Oversigten: klasser som kasser, noter i notefarven og relationerne med deres linjeføring. */
export const classOverview: DiagramOverview = {
  node(node: NodeLayout) {
    const note = (node.data as { kind?: string }).kind === 'note';
    return [{ path: rectPath(node), paint: 'fill', ...(note ? { tone: NOTE } : {}) }];
  },
  edge: relationOverview,
};

/** Typens tegninger uden for lærredet: SVG-eksporten og minikortet. */
export const classDrawings = { renderSvg: renderClassDiagramSvg, overview: classOverview };
