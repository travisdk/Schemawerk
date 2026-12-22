// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import {
  ACTION_NODE,
  BAR_NODE,
  CONTROL_FLOW,
  DECISION_NODE,
  END_NODE,
  FLOW_END_NODE,
  LANE_NODE,
  START_NODE,
} from '../constants';
import { createUmlActivityType } from '../type';
import { ActionNode, ControlNode, LaneNode } from './nodes';
import './activity.css';

export { ActionNode, ControlNode, LaneNode };

/** UML-aktivitetsdiagrammet klar til editoren. */
export const umlActivityDiagramType: EditorDiagramType = createUmlActivityType(
  {
    [ACTION_NODE]: ActionNode,
    [START_NODE]: ControlNode,
    [END_NODE]: ControlNode,
    [FLOW_END_NODE]: ControlNode,
    [DECISION_NODE]: ControlNode,
    [BAR_NODE]: ControlNode,
    [LANE_NODE]: LaneNode,
  },
  { [CONTROL_FLOW]: RelationEdge },
);
