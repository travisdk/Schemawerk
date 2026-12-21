// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState, type PointerEvent } from 'react';
import { ViewportPortal, useReactFlow } from '@xyflow/react';
import type { Point } from '@schemawerk/core';
import { useEditor, useEditorStore } from './context';
import type { FlowEdge, FlowNode } from './flow-elements';

/**
 * Håndtag på den markerede frie linje: ender og knækpunkter trækkes, og midtpunkter trækkes ud til
 * nye knækpunkter. Typen bestemmer, hvad slippet betyder (forbinde, gøre fri, flytte et knæk).
 */
export function LineHandles() {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const handles = useEditor((s) => s.type.lineHandles);
  const layout = useEditor((s) => s.layout);
  const selection = useEditor((s) => s.selection);
  const [drag, setDrag] = useState<{ id: string; at: Point } | null>(null);
  const edge = selection ? layout.edges.get(selection) : undefined;
  if (!edge || !handles) return null;
  const list = handles.handles(store.getState().context(), edge.id);
  const place = (e: { clientX: number; clientY: number }) =>
    flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
  const down = (id: string) => (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id, at: place(e) });
  };
  const move = (id: string) => (e: PointerEvent<HTMLDivElement>) => {
    if (drag?.id === id) setDrag({ id, at: place(e) });
  };
  const up = (id: string) => (e: PointerEvent<HTMLDivElement>) => {
    if (drag?.id !== id) return;
    setDrag(null);
    const state = store.getState();
    state.dispatch(handles.drop(state.context(), edge.id, id, place(e), { alt: e.altKey }));
  };
  return (
    <ViewportPortal>
      {list.map((h) => {
        const p = drag?.id === h.id ? drag.at : h.at;
        return (
          <div
            key={h.id}
            className={`dmx-line-handle dmx-line-handle-${h.kind} nopan nodrag`}
            data-testid={`line-handle-${h.id}`}
            style={{ left: p.x, top: p.y }}
            onPointerDown={down(h.id)}
            onPointerMove={move(h.id)}
            onPointerUp={up(h.id)}
            onDoubleClick={() => {
              // Dobbeltklik på et knækpunkt fjerner det.
              const state = store.getState();
              if (h.kind === 'bend')
                state.dispatch(
                  handles.drop(state.context(), edge.id, `${h.id}:remove`, h.at, { alt: false }),
                );
            }}
          />
        );
      })}
    </ViewportPortal>
  );
}
