// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, type RefObject } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useEditor, useEditorStore } from './context';
import type { FlowEdge, FlowNode } from './flow-elements';

/** Holder den valgte node synlig, når der navigeres med tastaturet. */
export function useKeepSelectionVisible(
  wrapper: RefObject<HTMLDivElement | null>,
  dragging: RefObject<string | null>,
): void {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const layout = useEditor((s) => s.layout);
  const selection = useEditor((s) => s.selection);
  useEffect(() => {
    const el = wrapper.current;
    const item = selection ? layout.nodes.get(selection) : undefined;
    if (!el || !item || dragging.current) return;
    const { x, y, zoom } = flow.getViewport();
    const margin = 40;
    const left = item.x * zoom + x;
    const top = item.y * zoom + y;
    const right = left + item.width * zoom;
    const bottom = top + item.height * zoom;
    if (
      left >= margin &&
      top >= margin &&
      right <= el.clientWidth - margin &&
      bottom <= el.clientHeight - margin
    )
      return;
    // En figur under redigering, der ligger helt uden for udsnittet, vises uden animation: lærredet
    // tegner kun synlige elementer, så tekstfeltet ellers fjernes og oprettes igen undervejs, og det
    // indtastede går tabt. Alt andet animeres som før.
    const hidden = right <= 0 || left >= el.clientWidth || bottom <= 0 || top >= el.clientHeight;
    const duration = hidden && store.getState().editing?.nodeId === selection ? 0 : 200;
    void flow.setCenter(item.x + item.width / 2, item.y + item.height / 2, { zoom, duration });
  }, [selection, layout, flow, dragging, store, wrapper]);
}
