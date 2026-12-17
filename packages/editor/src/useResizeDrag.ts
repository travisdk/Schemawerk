// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, type PointerEvent as ReactPointerEvent } from 'react';
import type { Rect, ResizeEdges } from '@schemawerk/core';
import { useCanvasZoom } from './canvas-zoom';
import { useEditorStore } from './context';

/** Rektanglet efter at de trukne kanter er flyttet (dx, dy). */
function moved(from: Rect, edges: ResizeEdges, dx: number, dy: number): Rect {
  return {
    x: from.x + (edges.left ? dx : 0),
    y: from.y + (edges.top ? dy : 0),
    width: from.width + (edges.right ? dx : 0) - (edges.left ? dx : 0),
    height: from.height + (edges.bottom ? dy : 0) - (edges.top ? dy : 0),
  };
}

/** Klikket der følger efter slip, må ikke nå lærredet (Shift+klik ville fravælge elementet). */
function swallowClick() {
  const stop = (e: MouseEvent) => e.stopPropagation();
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
}

/**
 * Træk i et håndtag: forhåndsvisning undervejs (linjerne følger med) og ét ændringstrin ved slip.
 * Lytter på vinduet, så trækket fortsætter, selv om håndtaget flytter sig under musen.
 */
export function useResizeDrag(id: string) {
  const store = useEditorStore();
  const zoom = useCanvasZoom();
  return useCallback(
    (event: ReactPointerEvent, edges: ResizeEdges) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.preventDefault();
      const state = store.getState();
      const from = state.layout.nodes.get(id);
      const assist = state.type.resizeAssist?.bind(state.type);
      if (!from || !assist) return;
      const origin = { x: event.clientX, y: event.clientY };
      const resized = (e: PointerEvent) => {
        const wanted = moved(
          from,
          edges,
          (e.clientX - origin.x) / zoom,
          (e.clientY - origin.y) / zoom,
        );
        const options = { edges, keepRatio: e.shiftKey, alt: e.altKey, measureText: state.measure };
        return assist(state.context(), id, wanted, options);
      };
      const move = (e: PointerEvent) => store.getState().setResizing({ nodeId: id, ...resized(e) });
      const end = (e: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        swallowClick();
        const now = store.getState();
        const { bounds } = resized(e);
        now.setResizing(null);
        const same = (['x', 'y', 'width', 'height'] as const).every((k) => bounds[k] === from[k]);
        if (e.type === 'pointerup' && !same)
          now.dispatch(now.type.resizeNode?.(now.context(), id, bounds) ?? null);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    },
    [id, store, zoom],
  );
}
