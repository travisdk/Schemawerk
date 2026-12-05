// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { memo } from 'react';
import type { MinimapDrawing, MinimapPath } from './minimap-drawing';

function Layer({ name, paths }: { name: string; paths: readonly MinimapPath[] }) {
  const filled = name === 'node';
  return (
    <g className={`dmx-minimap-${name}s`}>
      {paths.map((path, i) => (
        <path
          key={i}
          className={`dmx-minimap-${name}`}
          d={path.d}
          style={{
            ...(path.color ? (filled ? { fill: path.color } : { stroke: path.color }) : {}),
            ...(filled ? {} : { strokeWidth: path.weight }),
          }}
          {...(path.dashed ? { strokeDasharray: '3 2' } : {})}
        />
      ))}
    </g>
  );
}

/** Selve indholdet; memoiseret, så panorering og zoom kun flytter viewBox og masken. */
export const MinimapDrawingView = memo(function MinimapDrawingView({
  drawing,
}: {
  drawing: MinimapDrawing;
}) {
  return (
    <>
      <Layer name="frame" paths={drawing.frames} />
      <Layer name="line" paths={drawing.lines} />
      <Layer name="edge" paths={drawing.edges} />
      <Layer name="node" paths={drawing.fills} />
    </>
  );
});
