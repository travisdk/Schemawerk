// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { RefObject } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import type { FlowEdge, FlowNode } from './flow-elements';
import type { CanvasHandle } from './canvas-types';

/** Håndtagets punkter: mellem skærmen og diagrammet, regnet ud fra det udsnit, der vises nu. */
export function canvasPoints(
  flow: ReactFlowInstance<FlowNode, FlowEdge>,
  wrapper: RefObject<HTMLDivElement | null>,
): Pick<CanvasHandle, 'center' | 'pointAt'> {
  return {
    center: () => {
      const el = wrapper.current?.getBoundingClientRect();
      if (!el) return null;
      const client = { x: el.left + el.width / 2, y: el.top + el.height / 2 };
      return { client, point: flow.screenToFlowPosition(client) };
    },
    pointAt: (client) => {
      const r = wrapper.current?.getBoundingClientRect();
      if (!r || client.x < r.left || client.x > r.right) return null;
      if (client.y < r.top || client.y > r.bottom) return null;
      return flow.screenToFlowPosition(client, { snapToGrid: false });
    },
  };
}
