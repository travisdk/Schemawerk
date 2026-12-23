// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@schemawerk/editor';
import { ICON_NODE, LINE_EDGE, POINT_NODE, SHAPE_NODE } from '../constants';
import { createFreeformType } from '../type';
import { LineEdge } from './LineEdge';
import { IconNode, PointNode, ShapeNode } from './nodes';
import './canvas.css';
import './lines.css';

export { IconNode, LineEdge, PointNode, ShapeNode };

/** Frit diagram klar til editoren. */
export const freeformDiagramType: EditorDiagramType = createFreeformType(
  { [SHAPE_NODE]: ShapeNode, [ICON_NODE]: IconNode, [POINT_NODE]: PointNode },
  { [LINE_EDGE]: LineEdge },
);
