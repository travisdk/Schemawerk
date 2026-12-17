// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useReactFlow } from '@xyflow/react';
import type { Point } from '@schemawerk/core';
import { besideAt, fractionNear, lengthOf } from '../label-line';
import { labelBox, linePoints } from '../label-placement';
import type { RelationGeometry } from '../relations';

/** Så langt skal musen flyttes, før et tryk på teksten er et træk og ikke et klik. */
const THRESHOLD = 4;

/** Klikket efter et træk må ikke åbne redigeringen. */
function swallowClick() {
  const stop = (e: MouseEvent) => e.stopPropagation();
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
}

/** Træk i navnet langs linjen: forhåndsvisning undervejs, og andelen af længden gives ved slip. */
export function useLabelDrag(
  g: RelationGeometry,
  onMove: ((fraction: number) => void) | undefined,
) {
  const flow = useReactFlow();
  const [preview, setPreview] = useState<Point | null>(null);
  const start = (event: ReactPointerEvent) => {
    if (event.button !== 0 || !onMove) return;
    event.stopPropagation();
    const origin = { x: event.clientX, y: event.clientY };
    const points = linePoints(g);
    let fraction: number | null = null;
    const move = (e: PointerEvent) => {
      const far = Math.hypot(e.clientX - origin.x, e.clientY - origin.y) >= THRESHOLD;
      if (fraction === null && !far) return;
      const at = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      fraction = fractionNear(points, at);
      const size = labelBox(g.label, g.labelPoint, 'label');
      setPreview(besideAt(points, fraction * lengthOf(points), size, 5));
    };
    const end = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setPreview(null);
      if (fraction === null) return;
      swallowClick();
      if (e.type === 'pointerup') onMove(fraction);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  return { point: preview ?? g.labelPoint, onPointerDown: onMove ? start : undefined };
}
