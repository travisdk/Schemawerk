// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';
import { useReactFlow, useStore, useStoreApi } from '@xyflow/react';
import { XYMinimap, type XYMinimapInstance } from '@xyflow/system';

/**
 * Træk (panorér), hjul (zoom) og klik (centrér) i minikortet. Panorering og zoom er den samme kode
 * som React Flows egen MiniMap bruger. `scale` er diagramenheder pr. pixel i minikortet.
 */
export function useMinimapPanZoom(svg: RefObject<SVGSVGElement | null>, scale: number) {
  const store = useStoreApi();
  const flow = useReactFlow();
  const panZoom = useStore((s) => s.panZoom);
  const translateExtent = useStore((s) => s.translateExtent);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const instance = useRef<XYMinimapInstance | null>(null);
  const scaleRef = useRef(scale);
  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);
  useEffect(() => {
    if (!svg.current || !panZoom) return;
    const minimap = XYMinimap({
      domNode: svg.current,
      panZoom,
      getTransform: () => store.getState().transform,
      getViewScale: () => scaleRef.current,
    });
    instance.current = minimap;
    return () => minimap.destroy();
  }, [svg, panZoom, store]);
  useEffect(() => {
    instance.current?.update({
      translateExtent,
      width,
      height,
      pannable: true,
      zoomable: true,
      zoomStep: 1,
    });
  }, [translateExtent, width, height, panZoom]);
  /** Et klik centrerer udsnittet på det klikkede punkt. */
  return (event: ReactMouseEvent) => {
    const [x, y] = instance.current?.pointer(event) ?? [0, 0];
    void flow.setCenter(x, y, { zoom: flow.getZoom(), duration: 200 });
  };
}
