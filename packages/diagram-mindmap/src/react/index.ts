// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorDiagramType } from '@diagrammix/editor';
import { BRANCH_EDGE, ROOT_NODE, TOPIC_NODE } from '../constants';
import { createMindMapType } from '../type';
import { MindMapEdge } from './MindMapEdge';
import { MindMapNode } from './MindMapNode';
import './mindmap.css';

export { MindMapNode, MindMapEdge };

/** Mind map-diagramtypen klar til editoren. */
export const mindMapDiagramType: EditorDiagramType = createMindMapType(
  { [ROOT_NODE]: MindMapNode, [TOPIC_NODE]: MindMapNode },
  { [BRANCH_EDGE]: MindMapEdge },
);
