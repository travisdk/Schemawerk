// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode, FontSpec, TextMeasurer } from '@schemawerk/core';

/** En størrelse brugeren har valgt (`data.width`/`data.height`); udeladt: størrelsen følger teksten. */
export interface ManualSize {
  readonly width?: number;
  readonly height?: number;
}

const positive = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

export function manualSize(node: Pick<DiagramNode, 'data'>): ManualSize {
  const width = positive(node.data.width);
  const height = positive(node.data.height);
  return { ...(width ? { width } : {}), ...(height ? { height } : {}) };
}

/**
 * Bredden teksten ombrydes i: typens egen, eller den valgte bredde minus luften. Aldrig smallere end det
 * længste ord, så ord ikke knækkes.
 */
export function wrapWidth(
  node: Pick<DiagramNode, 'data' | 'text'>,
  natural: number,
  padding: number,
  font: FontSpec,
  measure: TextMeasurer,
): number {
  const { width } = manualSize(node);
  if (!width) return natural;
  const words = node.text.split(/\s+/).filter(Boolean);
  const longest = Math.max(0, ...words.map((w) => Math.ceil(measure(w, font))));
  return Math.max(longest, width - padding);
}

/** Den naturlige størrelse, gjort større til den valgte. */
export function grown(
  node: Pick<DiagramNode, 'data'>,
  natural: { readonly width: number; readonly height: number },
): { width: number; height: number } {
  const manual = manualSize(node);
  return {
    width: Math.max(natural.width, manual.width ?? 0),
    height: Math.max(natural.height, manual.height ?? 0),
  };
}
