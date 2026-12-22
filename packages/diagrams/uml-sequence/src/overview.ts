// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  linePath,
  rectPath,
  type DiagramOverview,
  type NodeLayout,
  type OverviewMark,
} from '@schemawerk/core';
import { relationOverview } from '@schemawerk/diagram-common';
import { fragmentData, participantData, refGeometry, SEQ_STYLE } from './layout';
import { renderSequenceSvg } from './svg';

/** En deltager: hovedet, livslinjen under det og aktiveringsbjælkerne. */
function participantMarks(node: NodeLayout): OverviewMark[] {
  const data = participantData(node);
  const cx = node.x + node.width / 2;
  const head = { x: node.x, y: node.y, width: node.width, height: data.headerHeight };
  return [
    { path: rectPath(head), paint: 'fill' },
    { path: linePath(cx, node.y + data.headerHeight, cx, node.y + node.height), paint: 'line' },
    ...data.bars.map((bar): OverviewMark => ({
      path: rectPath({
        x: cx + bar.x,
        y: node.y + bar.y,
        width: SEQ_STYLE.barWidth,
        height: bar.height,
      }),
      paint: 'fill',
    })),
  ];
}

/** Oversigten: deltagere med livslinjer, rammer (fragmenter og ref) og beskedernes pile. */
export const sequenceOverview: DiagramOverview = {
  node(node) {
    const { kind } = node.data as { kind?: string };
    if (kind === 'participant' || kind === 'actor') return participantMarks(node);
    if (fragmentData(node).kind === 'else')
      return [{ path: linePath(node.x, node.y, node.x + node.width, node.y), paint: 'line' }];
    return [{ path: rectPath(node), paint: 'frame' }];
  },
  edge(edge) {
    const ref = refGeometry(edge);
    return ref ? { path: rectPath(ref) } : relationOverview(edge);
  },
};

/** Typens tegninger uden for lærredet: SVG-eksporten og minikortet. */
export const sequenceDrawings = { renderSvg: renderSequenceSvg, overview: sequenceOverview };
