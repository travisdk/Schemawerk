// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { FontSpec, NodeLayout } from '@schemawerk/core';
import { FRAGMENT_OPERATORS } from './constants';
import { emptyFrames } from './fragments-empty';
import { operatorOf, type SequenceStructure } from './structure';

const EMPTY_HEIGHT = 56;
const MARGIN = 32;
const FRAME_FONT: FontSpec = { size: 12, weight: 700 };
const GUARD_FONT: FontSpec = { size: 12, weight: 400 };
const EMPTY_GAP = 14;

interface EmptyFrameInput {
  readonly s: SequenceStructure;
  /** Hvor under indholdet de tomme rammer begynder. */
  readonly top: number;
  readonly centers: readonly number[];
  textWidth(text: string, font: FontSpec): number;
}

/** Tomme rammer lægges nederst over alle livslinjerne; returnerer noderne og hvor de slutter. */
export function layoutEmptyFrames(input: EmptyFrameInput): {
  nodes: NodeLayout[];
  bottom: number;
} {
  const { s, centers, textWidth } = input;
  const nodes: NodeLayout[] = [];
  let y = input.top + EMPTY_GAP;
  for (const id of emptyFrames(s)) {
    const frame = s.nodeById.get(id);
    if (!frame) continue;
    const operator = operatorOf(frame);
    const tabWidth = textWidth(operator, FRAME_FONT) + 18;
    const guard = frame.text ? textWidth(`[${frame.text}]`, GUARD_FONT) : 0;
    const lo = (centers[0] ?? 0) - MARGIN;
    const hi = (centers.at(-1) ?? 0) + MARGIN;
    nodes.push({
      id,
      x: lo,
      y,
      width: Math.max(hi - lo, tabWidth + guard + 24),
      height: EMPTY_HEIGHT,
      passThrough: true,
      connectable: false,
      zIndex: 2,
      data: {
        kind: 'fragment',
        operator,
        guard: frame.text,
        tabWidth,
        ...(FRAGMENT_OPERATORS[operator]?.named ? { named: true } : {}),
      },
    });
    y += EMPTY_HEIGHT + EMPTY_GAP;
  }
  return { nodes, bottom: nodes.length > 0 ? y - EMPTY_GAP : input.top };
}
