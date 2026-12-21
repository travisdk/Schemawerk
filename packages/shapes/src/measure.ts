// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { estimateTextWidth, type FontSpec, type Rect, type TextMeasurer } from '@schemawerk/core';
import { shapeTextArea, textShare, type ShapeId } from './geometry';
import { fitShape, widestWord } from './wrap';

export interface ShapeMetrics {
  readonly font: FontSpec;
  readonly lineHeight: number;
  readonly minWidth: number;
  readonly minHeight: number;
  readonly padding: number;
  readonly maxTextWidth: number;
}

export interface MeasuredShape {
  readonly width: number;
  readonly height: number;
  readonly lines: readonly string[];
  /** Tekstfeltet (og ikonet) inden for figuren. */
  readonly textArea: Rect;
}

export interface MeasureInput {
  readonly shape: ShapeId;
  readonly text: string;
  readonly metrics: ShapeMetrics;
  /** Den størrelse brugeren har valgt; figuren bliver aldrig mindre. */
  readonly manual?: { readonly width?: number; readonly height?: number };
  /** Højden et ikon over teksten kræver (ikonet og luften under det); 0 uden ikon. */
  readonly iconExtra?: number;
  readonly measure?: TextMeasurer;
}

/** Figurens størrelse: teksten (og et ikon) holder sig inden for figuren, og en valgt størrelse tæller med. */
export function measureShapeBox(input: MeasureInput): MeasuredShape {
  const { shape, text, metrics, manual = {}, iconExtra = 0 } = input;
  const measure = input.measure ?? estimateTextWidth;
  const { font, padding, lineHeight } = metrics;
  const share = textShare(shape);
  // Er bredden valgt, ombrydes teksten til den; et ord knækkes aldrig.
  const textWidth = manual.width
    ? Math.max(widestWord(text, font, measure), manual.width * share.x - 2 * padding)
    : undefined;
  const fitted = fitShape(shape, text || ' ', {
    ...metrics,
    ...(textWidth === undefined ? {} : { textWidth }),
    measure,
  });
  const size = {
    width: Math.max(fitted.width, manual.width ?? 0),
    height: Math.max(fitted.height, manual.height ?? 0),
  };
  if (shape === 'connector') size.width = size.height = Math.max(size.width, size.height);
  const needed = fitted.lines.length * lineHeight + iconExtra;
  while (shapeTextArea(shape, size.width, size.height).height < needed) size.height += 8;
  if (shape === 'connector') size.width = size.height;
  return { ...size, lines: fitted.lines, textArea: shapeTextArea(shape, size.width, size.height) };
}

/** Omridset linjer klippes til: romben, ellipsen eller rektanglen. */
export function outlineKind(shape: ShapeId): 'rect' | 'ellipse' | 'diamond' {
  if (shape === 'decision') return 'diamond';
  if (shape === 'terminator' || shape === 'connector' || shape === 'ellipse') return 'ellipse';
  return 'rect';
}
