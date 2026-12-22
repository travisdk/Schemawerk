// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdgeProps } from '@schemawerk/editor';
import { RelationEdge } from '@schemawerk/diagram-common/react';
import { flowData } from '../layout';
import { t } from '../messages';

/** En datastrøm: den fælles relationslinje plus et advarselsmærke, når reglerne er brudt. */
export function FlowEdge(props: DiagramEdgeProps) {
  const { warning, midPoint } = flowData(props.edge);
  const message = warning && t('node.flowWarning', { message: warning });
  return (
    <>
      <RelationEdge {...props} />
      {message && (
        <g
          className="dfd-flow-warning"
          role="img"
          aria-label={message}
          transform={`translate(${midPoint.x} ${midPoint.y + 14})`}
        >
          <title>{message}</title>
          <circle r="8" />
          <text>!</text>
        </g>
      )}
    </>
  );
}
