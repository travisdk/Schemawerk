// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import { IMAGE_GAP } from '../image';
import { DecorRow } from './NodeDecor';
import type { MindMapNodeData } from '../layout';
import type { Side } from '../constants';

/** Nodens tekst (og ikoner og markører foran den). Teksten starter under billedet, hvis der er et. */
export function NodeText({
  d,
  side,
}: {
  readonly d: MindMapNodeData;
  readonly side: Side | 'center';
}) {
  const textInset = {
    left: side === 'left' ? d.badgeWidth : 0,
    right: side === 'left' ? 0 : d.badgeWidth,
  };
  const hasDecor = d.decor.length > 0;
  const placeholder = d.empty && !hasDecor && !d.image;
  return (
    <div
      className="mm-text"
      style={{
        top: d.image ? d.image.height + (d.empty ? 0 : IMAGE_GAP) : 0,
        left: textInset.left,
        right: textInset.right,
        padding: `${d.paddingY}px ${d.paddingX}px`,
        font: cssFont(d.font),
        lineHeight: `${d.lineHeight}px`,
        textAlign: d.variant === 'leaf' ? 'left' : 'center',
      }}
    >
      {d.lines.length === 0 && hasDecor && (
        <div className="mm-line">
          <DecorRow items={d.decor} />
        </div>
      )}
      {placeholder && <div className="mm-placeholder">…</div>}
      {d.lines.map((line, i) => (
        <div key={i} className="mm-line">
          {i === 0 && hasDecor && <DecorRow items={d.decor} />}
          {line}
        </div>
      ))}
    </div>
  );
}
