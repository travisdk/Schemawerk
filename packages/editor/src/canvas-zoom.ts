// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useStore } from '@xyflow/react';

/** Lærredets zoom (1 = 100 %). Komponenter der tegner træk i skærmkoordinater omregner med den. */
export function useCanvasZoom(): number {
  return useStore((s) => s.transform[2]) || 1;
}
