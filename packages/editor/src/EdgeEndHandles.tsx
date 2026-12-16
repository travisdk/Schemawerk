// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState, type PointerEvent } from 'react';
import { ViewportPortal, useReactFlow } from '@xyflow/react';
import type { EdgeSide, Point } from '@schemawerk/core';
import { useEditor, useEditorStore } from './context';
import type { FlowEdge, FlowNode } from './flow-elements';

type End = 'source' | 'target';

const sidePoint = (r: { x: number; y: number; width: number; height: number }, s: EdgeSide) =>
  s === 'left'
    ? { x: r.x, y: r.y + r.height / 2 }
    : s === 'right'
      ? { x: r.x + r.width, y: r.y + r.height / 2 }
      : s === 'top'
        ? { x: r.x + r.width / 2, y: r.y }
        : { x: r.x + r.width / 2, y: r.y + r.height };

/**
 * Håndtag på enderne af den valgte relation: træk en ende hen til en anden side af kassen, og slip.
 * Valget gemmes i filen; «Automatisk placering» i højrekliksmenuen nulstiller det.
 */
export function EdgeEndHandles() {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const type = useEditor((s) => s.type);
  const layout = useEditor((s) => s.layout);
  const selection = useEditor((s) => s.selection);
  const [drag, setDrag] = useState<{ end: End; side: EdgeSide | null } | null>(null);
  const edge = selection ? layout.edges.get(selection) : undefined;
  const ends = type.edgeEnds;
  if (!edge || !ends) return null;

  const sideAt = (end: End, event: { clientX: number; clientY: number }): EdgeSide | null => {
    const point: Point = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    return ends.sideAt(store.getState().context(), edge.id, end, point);
  };
  const start = (end: End) => (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ end, side: sideAt(end, event) });
  };
  const move = (end: End) => (event: PointerEvent<HTMLDivElement>) => {
    if (drag?.end === end) setDrag({ end, side: sideAt(end, event) });
  };
  const finish = (end: End) => (event: PointerEvent<HTMLDivElement>) => {
    if (drag?.end !== end) return;
    const side = sideAt(end, event);
    setDrag(null);
    const state = store.getState();
    if (side) state.dispatch(ends.setSide(state.context(), edge.id, end, side));
  };
  const target = drag?.side
    ? layout.nodes.get(drag.end === 'source' ? edge.source : edge.target)
    : null;
  const preview = target && drag?.side ? sidePoint(target, drag.side) : null;
  return (
    <ViewportPortal>
      {(['source', 'target'] as const).map((end) => {
        const p = end === 'source' ? edge.sourcePoint : edge.targetPoint;
        return (
          <div
            key={end}
            className="dmx-edge-end nopan nodrag"
            data-testid={`edge-end-${end}`}
            style={{ left: p.x, top: p.y }}
            onPointerDown={start(end)}
            onPointerMove={move(end)}
            onPointerUp={finish(end)}
          />
        );
      })}
      {preview && (
        <div
          className="dmx-edge-end-preview"
          data-testid="edge-end-preview"
          style={{ left: preview.x, top: preview.y }}
        />
      )}
    </ViewportPortal>
  );
}
