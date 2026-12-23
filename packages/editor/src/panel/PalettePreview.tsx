// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PalettePreview as Preview } from '@schemawerk/core';
import { IconGlyph } from '../IconGlyph';

/** Et lille billede af elementet på paletteknappen. */
export function PalettePreview({ preview }: { readonly preview: Preview }) {
  if (preview.kind === 'glyph') return <span className="dmx-pal-glyph">{preview.text}</span>;
  if (preview.kind === 'icon') return <IconGlyph icon={preview.icon} size={22} />;
  const { width, height, parts } = preview;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {parts.map((part, i) => (
        <path
          key={i}
          d={part.d}
          transform="translate(2 2)"
          className={part.fill ? 'dmx-pal-fill' : 'dmx-pal-line'}
        />
      ))}
    </svg>
  );
}
