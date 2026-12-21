// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Background, BackgroundVariant } from '@xyflow/react';
import type { DragGuide } from '@schemawerk/core';
import { DiagramMinimap } from './DiagramMinimap';
import { EdgeEndHandles } from './EdgeEndHandles';
import { LineHandles } from './LineHandles';
import { SnapGuides } from './SnapGuides';

/** Det der ligger oven på lærredet i React Flow: prikgitter, hjælpelinjer, relationsenders håndtag og minikort. */
export function CanvasOverlay({ guides }: { readonly guides: readonly DragGuide[] }) {
  return (
    <>
      {/* Diskret prikgitter, der følger med ved panorering og zoom. */}
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="var(--dmx-grid)" />
      <SnapGuides guides={guides} />
      <EdgeEndHandles />
      <LineHandles />
      <DiagramMinimap />
    </>
  );
}
