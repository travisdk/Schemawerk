// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState, type PointerEvent } from 'react';
import { useReactFlow } from '@xyflow/react';
import type { Point } from '@schemawerk/core';
import { fractionNear, pointAlong } from '../line-path';

/** Så langt skal musen flyttes, før et tryk på teksten er et træk. */
const THRESHOLD = 4;

/** Træk i linjens tekst hen ad linjen: forhåndsvisning undervejs, og andelen af længden gives ved slip. */
export function useLabelDrag(
  samples: readonly Point[],
  enabled: boolean,
  onMove: (fraction: number) => void,
) {
  const flow = useReactFlow();
  const [preview, setPreview] = useState<number | null>(null);
  const start = (event: PointerEvent) => {
    if (event.button !== 0 || !enabled) return;
    event.stopPropagation();
    const origin = { x: event.clientX, y: event.clientY };
    let moved = false;
    const fractionAt = (e: globalThis.PointerEvent) =>
      fractionNear(samples, flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
    const move = (e: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < THRESHOLD) return;
      moved = true;
      setPreview(fractionAt(e));
    };
    const end = (e: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      setPreview(null);
      if (moved) onMove(fractionAt(e));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
  };
  return { start, at: preview === null ? null : pointAlong(samples, preview) };
}
