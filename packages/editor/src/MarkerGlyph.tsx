// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { markerGlyphs, type Glyph } from '@schemawerk/core';

/** En markør tegnet med samme geometri som i diagrammet (ikke en skrifttypeglyf). */
export function MarkerGlyph({ id, size = 18 }: { readonly id: string; readonly size?: number }) {
  return (
    <svg
      className="dmx-marker-glyph"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden="true"
    >
      {markerGlyphs(id, 'currentColor', 'Canvas').map((g, i) => (
        <GlyphElement key={i} glyph={g} />
      ))}
    </svg>
  );
}

function GlyphElement({ glyph }: { readonly glyph: Glyph }) {
  switch (glyph.kind) {
    case 'circle':
      return (
        <circle
          cx={glyph.cx}
          cy={glyph.cy}
          r={glyph.r}
          fill={glyph.fill ?? 'none'}
          stroke={glyph.stroke}
          strokeWidth={glyph.strokeWidth}
        />
      );
    case 'path':
      return (
        <path
          d={glyph.d}
          fill={glyph.fill ?? 'none'}
          stroke={glyph.stroke}
          strokeWidth={glyph.strokeWidth}
          strokeLinecap="round"
        />
      );
    case 'text':
      return (
        <text
          x={glyph.x}
          y={glyph.y}
          dominantBaseline="central"
          textAnchor="middle"
          fontSize={glyph.size}
          fontWeight={700}
          fill={glyph.fill}
        >
          {glyph.text}
        </text>
      );
  }
}
