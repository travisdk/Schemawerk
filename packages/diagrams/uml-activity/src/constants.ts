// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { EdgeAppearance } from '@schemawerk/diagram-common';
import { t } from './messages';

export const UML_ACTIVITY_TYPE_ID = 'uml-activity';
export const ACTION_NODE = 'uml.action';
export const START_NODE = 'uml.act-initial';
export const END_NODE = 'uml.act-final';
export const FLOW_END_NODE = 'uml.flow-final';
export const DECISION_NODE = 'uml.decision';
export const BAR_NODE = 'uml.fork';
export const LANE_NODE = 'uml.lane';
export const CONTROL_FLOW = 'uml.control-flow';

/** Noder der deltager i forløbet (alt undtagen svømmebaner). */
export const FLOW_NODES = [
  ACTION_NODE,
  START_NODE,
  END_NODE,
  FLOW_END_NODE,
  DECISION_NODE,
  BAR_NODE,
] as const;

export const FLOW_APPEARANCE: EdgeAppearance = {
  style: {
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'arrow',
    labels: 'name',
    labelCaption: t('relation.guardCaption'),
  },
};

export const ACTIVITY_CONNECTION_KINDS: readonly ConnectionKind[] = [
  { id: CONTROL_FLOW, label: t('relation.controlFlow') },
];
