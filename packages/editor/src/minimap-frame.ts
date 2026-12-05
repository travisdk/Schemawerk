// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Rect } from '@schemawerk/core';

/** Minikortets størrelse på skærmen (som React Flows MiniMap). */
export const MINIMAP_SIZE = { width: 200, height: 150 } as const;

/** Luft om indholdet, målt i skærmpixels. */
const MARGIN = 5;

/** Udsnittet af lærredet i diagramkoordinater ud fra transformationen [x, y, zoom]. */
export function visibleRect(
  [x, y, zoom]: readonly [number, number, number],
  width: number,
  height: number,
): Rect {
  return { x: -x / zoom, y: -y / zoom, width: width / zoom, height: height / zoom };
}

/**
 * Minikortets viewBox: diagrammet og udsnittet tilsammen, centreret med margen.
 * `scale` er diagramenheder pr. skærmpixel i minikortet (bruges til panorering).
 */
export function minimapFrame(bounds: Rect | null, view: Rect): { box: Rect; scale: number } {
  const left = Math.min(view.x, bounds?.x ?? view.x);
  const top = Math.min(view.y, bounds?.y ?? view.y);
  const right = Math.max(view.x + view.width, bounds ? bounds.x + bounds.width : -Infinity);
  const bottom = Math.max(view.y + view.height, bounds ? bounds.y + bounds.height : -Infinity);
  const scale = Math.max(
    (right - left) / MINIMAP_SIZE.width,
    (bottom - top) / MINIMAP_SIZE.height,
  );
  const width = scale * (MINIMAP_SIZE.width + 2 * MARGIN);
  const height = scale * (MINIMAP_SIZE.height + 2 * MARGIN);
  return {
    box: { x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height },
    scale,
  };
}
