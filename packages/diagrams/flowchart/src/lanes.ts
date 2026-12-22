// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createLanes } from '@schemawerk/diagram-common';
import { LANE_NODE, LANE_STYLE } from './constants';
import { measureShape } from './measure';
import { t } from './messages';
import { directionOf, isShape } from './model';

/** Svømmebanerne følger forløbets retning: lodrette ved top-til-bund, vandrette ved venstre-mod-højre. */
export const flowchartLanes = createLanes({
  laneType: LANE_NODE,
  style: LANE_STYLE,
  isMember: isShape,
  size: (node) => measureShape(node),
  axis: (doc) => (directionOf(doc) === 'right' ? 'rows' : 'columns'),
  labels: {
    move: t('command.move'),
    moveLane: t('command.moveLane'),
    deleteLane: t('command.deleteLane'),
    laneWidth: t('command.laneWidth'),
    arrangeLanes: t('command.arrangeLanes'),
  },
});
