// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import { FLOW_EDGE, LANE_NODE, SHAPE_NODE } from '../constants';
import { createFlowchartType } from '../type';
import { LaneNode, ShapeNode } from './nodes';
import './flowchart.css';

export { LaneNode, ShapeNode };

/** Flowchart klar til editoren. */
export const flowchartDiagramType: EditorDiagramType = createFlowchartType(
  { [SHAPE_NODE]: ShapeNode, [LANE_NODE]: LaneNode },
  { [FLOW_EDGE]: RelationEdge },
);
