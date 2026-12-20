// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  type DiagramNode,
  type Rect,
  type TextMeasurer,
} from '@schemawerk/core';
import { fitShape, shapeTextArea, textShare, widestWord, type ShapeId } from '@schemawerk/shapes';
import { grown, manualSize } from '@schemawerk/uml-common';
import { SHAPE_FONT } from './constants';
import { iconOf, shapeOf } from './model';

export const SHAPE_STYLE = {
  font: SHAPE_FONT,
  lineHeight: 18,
  minWidth: 110,
  minHeight: 48,
  padding: 12,
  maxTextWidth: 180,
} as const;

/** Et ikon står over teksten. */
export const ICON_SIZE = 20;
export const ICON_GAP = 6;

export interface MeasuredShape {
  readonly width: number;
  readonly height: number;
  readonly lines: readonly string[];
  /** Tekstfeltet (og ikonet) inden for figuren. */
  readonly textArea: Rect;
}

/** Figurens størrelse: teksten (og ikonet) holder sig inden for figuren, og en valgt størrelse tæller med. */
export function measureShape(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
  shape: ShapeId = shapeOf(node),
): MeasuredShape {
  const { font, padding, lineHeight } = SHAPE_STYLE;
  const share = textShare(shape);
  const { width } = manualSize(node);
  // Er bredden valgt, ombrydes teksten til den; et ord knækkes aldrig.
  const textWidth = width
    ? Math.max(widestWord(node.text, font, measure), width * share.x - 2 * padding)
    : undefined;
  const fitted = fitShape(shape, node.text || ' ', {
    ...SHAPE_STYLE,
    ...(textWidth === undefined ? {} : { textWidth }),
    measure,
  });
  const size = grown(node, fitted);
  if (shape === 'connector') size.width = size.height = Math.max(size.width, size.height);
  const extra = iconOf(node) ? ICON_SIZE + ICON_GAP : 0;
  const needed = fitted.lines.length * lineHeight + extra;
  while (shapeTextArea(shape, size.width, size.height).height < needed) size.height += 8;
  if (shape === 'connector') size.width = size.height;
  return { ...size, lines: fitted.lines, textArea: shapeTextArea(shape, size.width, size.height) };
}
