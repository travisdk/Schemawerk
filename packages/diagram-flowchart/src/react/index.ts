// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/uml-common/react';
import { FLOW_EDGE, SHAPE_NODE } from '../constants';
import { createFlowchartType } from '../type';
import { ShapeNode } from './nodes';
import './flowchart.css';

export { ShapeNode };

/** Flowchart klar til editoren. */
export const flowchartDiagramType: EditorDiagramType = createFlowchartType(
  { [SHAPE_NODE]: ShapeNode },
  { [FLOW_EDGE]: RelationEdge },
);
