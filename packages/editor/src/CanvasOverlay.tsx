// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Background, BackgroundVariant } from '@xyflow/react';
import { DiagramMinimap } from './DiagramMinimap';

/** Det der ligger oven på lærredet i React Flow: prikgitteret og minikortet. */
export function CanvasOverlay() {
  return (
    <>
      {/* Diskret prikgitter, der følger med ved panorering og zoom. */}
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="var(--dmx-grid)" />
      <DiagramMinimap />
    </>
  );
}
