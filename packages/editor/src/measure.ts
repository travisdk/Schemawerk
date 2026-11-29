// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont, estimateTextWidth, type TextMeasurer } from '@diagrammix/core';

/**
 * Præcis tekstmåling via canvas, så layoutet passer til den viste skrift.
 * Falder tilbage til kernens estimat hvis canvas ikke findes (fx i tests).
 */
export function createCanvasMeasurer(): TextMeasurer {
  let context: CanvasRenderingContext2D | null = null;
  try {
    context =
      typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  } catch {
    context = null;
  }
  if (!context) return estimateTextWidth;
  const ctx = context;
  const cache = new Map<string, number>();
  return (text, font) => {
    const key = `${font.weight}|${font.size}|${text}`;
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    ctx.font = cssFont(font);
    const width = ctx.measureText(text).width;
    if (cache.size > 5000) cache.clear();
    cache.set(key, width);
    return width;
  };
}
