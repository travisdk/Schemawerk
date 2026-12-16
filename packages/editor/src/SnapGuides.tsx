// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ViewportPortal } from '@xyflow/react';
import type { DragGuide } from '@schemawerk/core';

/** De tynde hjælpelinjer under træk, tegnet i diagrammets egne koordinater. */
export function SnapGuides({ guides }: { readonly guides: readonly DragGuide[] }) {
  if (guides.length === 0) return null;
  return (
    <ViewportPortal>
      {guides.map((g, i) => (
        <div
          key={`${g.axis}-${g.at}-${i}`}
          className="dmx-snap-guide"
          data-testid="snap-guide"
          data-axis={g.axis}
          style={
            g.axis === 'x'
              ? { left: g.at - 0.5, top: g.from, height: g.to - g.from, width: 1 }
              : { left: g.from, top: g.at - 0.5, width: g.to - g.from, height: 1 }
          }
        />
      ))}
    </ViewportPortal>
  );
}
