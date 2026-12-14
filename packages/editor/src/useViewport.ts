// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { useReactFlow, type Viewport } from '@xyflow/react';
import type { CanvasHandle } from './canvas-types';
import { useEditor, useEditorStore } from './context';
import type { FlowEdge, FlowNode } from './flow-elements';

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2.5;
const FIT_MAX_ZOOM = 1.25;
/** Tilpas til skærm runder zoom ned til hele trin, så teksten ikke skaleres med skæve faktorer. */
const FIT_ZOOM_STEP = 0.05;

/**
 * Lærredets forskydning på hele pixel: tekst der ligger forskudt en brøkdel
 * af en pixel, tegnes sløret (især i WebKit, som Tauri bruger).
 */
export const crisp = (viewport: Viewport): Viewport => ({
  x: Math.round(viewport.x),
  y: Math.round(viewport.y),
  zoom: viewport.zoom,
});

/**
 * Står lærredet stille? Meldingen kommer op til 150 ms efter stoppet; en animation i gang (fx «Fit»)
 * må ikke afbrydes af afrundingen.
 */
function isSettled(now: Viewport, viewport: Viewport, animating: boolean): boolean {
  return !animating && now.x === viewport.x && now.y === viewport.y && now.zoom === viewport.zoom;
}

/** Er React Flow midt i en animeret flytning (den markerer det på renderer-elementet)? */
function isAnimating(el: Element | null): boolean {
  const pane = el?.querySelector('.react-flow__renderer');
  return Boolean(pane && '__transition' in pane);
}

/**
 * Lærredets udsnit: zoom, tilpas til skærm, hold den valgte node synlig, og gem det synlige
 * udsnit i storen. `handle` er den API forælderen og værten bruger.
 */
export function useViewport(dragging: RefObject<string | null>) {
  const store = useEditorStore();
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const wrapper = useRef<HTMLDivElement>(null);
  const layout = useEditor((s) => s.layout);
  const selection = useEditor((s) => s.selection);
  const loadCount = useEditor((s) => s.loadCount);

  const updateViewport = useCallback(
    (viewport: Viewport) => {
      const el = wrapper.current;
      if (!el || el.clientWidth === 0) return;
      const { x, y, zoom } = viewport;
      store.getState().setViewport({
        x: -x / zoom,
        y: -y / zoom,
        width: el.clientWidth / zoom,
        height: el.clientHeight / zoom,
      });
    },
    [store],
  );

  const fit = useCallback(
    (animate = true) => {
      const el = wrapper.current;
      const { bounds } = store.getState().layout;
      if (!el || el.clientWidth === 0) return;
      const padding = 48;
      const exact = Math.min(
        (el.clientWidth - padding * 2) / Math.max(bounds.width, 1),
        (el.clientHeight - padding * 2) / Math.max(bounds.height, 1),
      );
      const stepped = Math.floor(exact / FIT_ZOOM_STEP + 1e-9) * FIT_ZOOM_STEP;
      const zoom = Math.min(FIT_MAX_ZOOM, Math.max(MIN_ZOOM, stepped || exact));
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      const viewport = crisp({
        x: el.clientWidth / 2 - cx * zoom,
        y: el.clientHeight / 2 - cy * zoom,
        zoom,
      });
      void flow.setViewport(viewport, animate ? { duration: 250 } : undefined);
      updateViewport(viewport);
    },
    [flow, store, updateViewport],
  );

  const handle = useMemo<CanvasHandle>(
    () => ({
      clientPointOf: (id: string) => {
        const state = store.getState();
        const node = state.layout.nodes.get(id);
        const edge = state.layout.edges.get(id);
        const p = node
          ? { x: node.x + node.width / 2, y: node.y + node.height / 2 }
          : edge
            ? {
                x: (edge.sourcePoint.x + edge.targetPoint.x) / 2,
                y: (edge.sourcePoint.y + edge.targetPoint.y) / 2,
              }
            : null;
        return p ? flow.flowToScreenPosition(p) : null;
      },
      center: () => {
        const el = wrapper.current?.getBoundingClientRect();
        if (!el) return null;
        const client = { x: el.left + el.width / 2, y: el.top + el.height / 2 };
        return { client, point: flow.screenToFlowPosition(client) };
      },
      fit,
      zoomIn: () => void flow.zoomIn({ duration: 150 }),
      zoomOut: () => void flow.zoomOut({ duration: 150 }),
      focus: () => wrapper.current?.focus({ preventScroll: true }),
    }),
    [fit, flow, store],
  );

  // Tilpas til skærm når et nyt dokument indlæses.
  useEffect(() => {
    const id = requestAnimationFrame(() => fit(false));
    return () => cancelAnimationFrame(id);
  }, [loadCount, fit]);

  // Hold den valgte node synlig, når der navigeres med tastaturet.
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
    void flow.setCenter(item.x + item.width / 2, item.y + item.height / 2, { zoom, duration: 200 });
  }, [selection, layout, flow, dragging]);

  /** Efter panorering og zoom: læg lærredet på hele pixel, så teksten er skarp, men kun hvis det står stille. */
  const onMoveEnd = useCallback(
    (_event: unknown, viewport: Viewport) => {
      const now = flow.getViewport();
      const settled = isSettled(now, viewport, isAnimating(wrapper.current));
      const snapped = crisp(viewport);
      const moved = snapped.x !== viewport.x || snapped.y !== viewport.y;
      if (settled && moved) void flow.setViewport(snapped);
      updateViewport(settled ? snapped : viewport);
    },
    [flow, updateViewport],
  );

  return { wrapper, handle, updateViewport, onMoveEnd };
}
