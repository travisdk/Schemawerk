// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdgeProps } from '@diagrammix/editor';
import { branchPath, mindMapEdgeData } from '../layout';
import { edgeStrokeWidth } from '../svg';
import { branchColorValue } from './MindMapNode';

/** Blød kurve i grenens farve; tykkere tæt på centrum. */
export function MindMapEdge({ edge }: DiagramEdgeProps) {
  const data = mindMapEdgeData(edge);
  return (
    <path
      className="mm-edge"
      d={branchPath(edge.sourcePoint, edge.targetPoint)}
      style={{ stroke: branchColorValue(data.color), strokeWidth: edgeStrokeWidth(data.depth) }}
    />
  );
}
