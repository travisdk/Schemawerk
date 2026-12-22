// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  type DiagramNode,
  type NodeImage,
  type TextMeasurer,
} from '@schemawerk/core';
import { measureShapeBox, type MeasuredShape, type ShapeMetrics } from '@schemawerk/shapes';
import { manualSize } from '@schemawerk/diagram-common';
import { ICON_DEFAULT, SHAPE_FONT } from './constants';
import { fontSizeOf, iconOf, shapeOf } from './model';

export const ICON_SIZE = 20;
export const ICON_GAP = 6;

/** Målene afhænger af skriftstørrelsen og om teksten er fed. */
export function metricsOf(node: DiagramNode): ShapeMetrics {
  const size = fontSizeOf(node);
  return {
    font: { size, weight: node.data.bold === true ? 700 : SHAPE_FONT.weight },
    lineHeight: Math.round(size * 1.3),
    minWidth: shapeOf(node) === 'text' ? 24 : 80,
    minHeight: shapeOf(node) === 'text' ? 24 : 40,
    padding: 12,
    maxTextWidth: 260,
  };
}

export function measureShape(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
  image: NodeImage | null = null,
): MeasuredShape {
  const metrics = metricsOf(node);
  const imageWidth = image ? image.width + 2 * metrics.padding : 0;
  return measureShapeBox({
    shape: shapeOf(node),
    text: node.text,
    metrics: { ...metrics, minWidth: Math.max(metrics.minWidth, imageWidth) },
    manual: manualSize(node),
    // Billedet og ikonet står over teksten.
    iconExtra: (image ? image.height + ICON_GAP : 0) + (iconOf(node) ? ICON_SIZE + ICON_GAP : 0),
    measure,
  });
}

/** Et selvstændigt ikon har den valgte størrelse, ellers standardstørrelsen; altid kvadratisk. */
export function iconSize(node: DiagramNode): number {
  const { width, height } = manualSize(node);
  return Math.max(16, width ?? height ?? ICON_DEFAULT);
}
