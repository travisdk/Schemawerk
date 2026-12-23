// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, type RefObject } from 'react';
import { useReactFlow, type Viewport } from '@xyflow/react';

/**
 * Melder udsnittet igen, når lærredet skifter størrelse (sidepanelet foldes, vinduet ændres), så nye
 * elementer lægges midt i det, der faktisk kan ses.
 */
export function useViewportResize(
  wrapper: RefObject<HTMLDivElement | null>,
  update: (viewport: Viewport) => void,
): void {
  const flow = useReactFlow();
  useEffect(() => {
    const el = wrapper.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => update(flow.getViewport()));
    observer.observe(el);
    return () => observer.disconnect();
  }, [wrapper, flow, update]);
}
