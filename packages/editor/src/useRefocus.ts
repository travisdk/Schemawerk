// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, type RefObject } from 'react';
import type { CanvasHandle } from './canvas-types';

/** Giver lærredet fokus igen, enten straks eller når en handling er færdig og ingen dialog er åben. */
export function useRefocus(canvas: RefObject<CanvasHandle | null>) {
  const refocus = useCallback(() => canvas.current?.focus(), [canvas]);
  const after = useCallback(
    <T>(promise: Promise<T>) =>
      promise.finally(() => {
        if (!document.querySelector('[role="dialog"]')) refocus();
      }),
    [refocus],
  );
  return { refocus, after };
}
