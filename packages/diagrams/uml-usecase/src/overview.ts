// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  ellipsePath,
  rectPath,
  type DiagramOverview,
  type NodeLayout,
  type OverviewMark,
} from '@schemawerk/core';
import { relationOverview, UML_THEME } from '@schemawerk/diagram-common';
import { useCaseNodeData } from './layout';
import { renderUseCaseSvg } from './svg';

/** Aktøren er lille; en kraftigere farve end kassernes gør den synlig. */
const FIGURE = { light: UML_THEME.light.line, dark: UML_THEME.dark.line };

/** Aktøren som en lille silhuet: hoved og krop midt i nodens bredde. */
function actorMarks({ x, y, width, height }: NodeLayout): OverviewMark[] {
  const cx = x + width / 2;
  const head = height * 0.32;
  const body = Math.min(width, height * 0.6);
  const top = y + head;
  const bottom = y + height * 0.8;
  return [
    {
      path: ellipsePath({ x: cx - head / 2, y, width: head, height: head }),
      paint: 'fill',
      tone: FIGURE,
    },
    {
      path: `M${cx} ${top}L${cx + body / 2} ${bottom}H${cx - body / 2}z`,
      paint: 'fill',
      tone: FIGURE,
    },
  ];
}

/** Oversigten: aktører, ellipser, systemgrænser som rammer og relationernes linjer. */
export const useCaseOverview: DiagramOverview = {
  node(node) {
    const { kind } = useCaseNodeData(node);
    if (kind === 'actor') return actorMarks(node);
    if (kind === 'usecase') return [{ path: ellipsePath(node), paint: 'fill' }];
    return [{ path: rectPath(node), paint: 'frame' }];
  },
  edge: relationOverview,
};

/** Typens tegninger uden for lærredet: SVG-eksporten og minikortet. */
export const useCaseDrawings = { renderSvg: renderUseCaseSvg, overview: useCaseOverview };
