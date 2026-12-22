// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { estimateTextWidth, type DiagramNode, type TextMeasurer } from '@schemawerk/core';
import { measureShapeBox, type MeasuredShape, type ShapeId } from '@schemawerk/shapes';
import { manualSize } from '@schemawerk/diagram-common';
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

export type { MeasuredShape };

/** Figurens størrelse: teksten (og ikonet) holder sig inden for figuren, og en valgt størrelse tæller med. */
export function measureShape(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
  shape: ShapeId = shapeOf(node),
): MeasuredShape {
  return measureShapeBox({
    shape,
    text: node.text,
    metrics: SHAPE_STYLE,
    manual: manualSize(node),
    iconExtra: iconOf(node) ? ICON_SIZE + ICON_GAP : 0,
    measure,
  });
}
