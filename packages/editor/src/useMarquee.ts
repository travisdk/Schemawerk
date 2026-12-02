// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useEditorStore } from './context';
import type { FlowEdge, FlowNode } from './flow-elements';
import type { MarqueeRect } from './Marquee';

/**
 * Markeringsfirkant: træk på den tomme flade markerer de noder der ligger helt inden for.
 * Med Shift/Ctrl/Cmd føjes de til den eksisterende markering.
 */
export function useMarquee(multiEnabled: boolean) {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent) => {
      if (!multiEnabled || event.button !== 0) return;
      // Kun selve den tomme flade (noder og kanter ligger også inde i .react-flow__pane).
      if (
        !(event.target instanceof Element) ||
        !event.target.classList.contains('react-flow__pane')
      )
        return;
      if (store.getState().editing) return;
      const additive = event.shiftKey || event.ctrlKey || event.metaKey;
      const x0 = event.clientX;
      const y0 = event.clientY;
      let moved = false;
      const onMove = (e: PointerEvent) => {
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
        moved = true;
        setMarquee({ x0, y0, x1: e.clientX, y1: e.clientY });
      };
      const onUp = (e: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setMarquee(null);
        if (!moved) {
          // Klik på den tomme flade (React Flow melder det ikke, når venstre træk ikke panorerer).
          if (!additive) store.getState().select(null);
          return;
        }
        const a = flow.screenToFlowPosition({
          x: Math.min(x0, e.clientX),
          y: Math.min(y0, e.clientY),
        });
        const b = flow.screenToFlowPosition({
          x: Math.max(x0, e.clientX),
          y: Math.max(y0, e.clientY),
        });
        const state = store.getState();
        const inside = [...state.layout.nodes.values()]
          .filter((n) => n.x >= a.x && n.y >= a.y && n.x + n.width <= b.x && n.y + n.height <= b.y)
          .map((n) => n.id);
        const base = additive
          ? state.multi.length > 0
            ? state.multi
            : state.selection
              ? [state.selection]
              : []
          : [];
        state.selectMany([...new Set([...base, ...inside])]);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [flow, multiEnabled, store],
  );

  return { marquee, onPointerDown };
}
