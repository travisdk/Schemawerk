// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { estimateTextWidth } from '@schemawerk/core';
import { wrapText, type DiagramDocument, type FontSpec } from '@schemawerk/core';
import { DECOR_SIZE, DECOR_TEXT_GAP, decorItemsOf, decorWidth, type DecorItem } from './decor';

/**
 * Teksten og ikonrækken i et emne, målt til layoutet: linjerne, deres bredder og den samlede størrelse.
 * Ikonrækken står først på første linje; uden tekst står den alene.
 */
export interface TextBlock {
  readonly lines: readonly string[];
  readonly lineWidths: readonly number[];
  readonly decor: readonly DecorItem[];
  /** Bredden af ikonrækken, mellemrummet og den bredeste tekstlinje. */
  readonly contentWidth: number;
  /** Højden af teksten, eller af ikonrækken når der ingen tekst er. */
  readonly height: number;
}

export interface TextBlockInput {
  readonly doc: DiagramDocument;
  readonly id: string;
  readonly text: string;
  readonly font: FontSpec;
  readonly maxTextWidth: number;
  readonly lineHeight: number;
  readonly measure: typeof estimateTextWidth;
  readonly hasImage: boolean;
}

export function textBlockOf(input: TextBlockInput): TextBlock {
  const { doc, id, text, font, maxTextWidth, lineHeight, measure, hasImage } = input;
  const decor = decorItemsOf(doc, id);
  const empty = text.length === 0;
  // Et billede uden tekst får ingen placeholder; tekst og billede stables med et mellemrum.
  const lines =
    empty && !hasImage && decor.length === 0
      ? ['']
      : empty
        ? []
        : wrapText(text, maxTextWidth, font, measure);
  const lineWidths = lines.map((l) => Math.ceil(measure(l, font)));
  const textWidth = Math.max(0, ...lineWidths);
  const decorW = decorWidth(decor);
  const contentWidth = decorW + (decorW > 0 && lines.length > 0 ? DECOR_TEXT_GAP : 0) + textWidth;
  const height = lines.length > 0 ? lines.length * lineHeight : decor.length > 0 ? DECOR_SIZE : 0;
  return { lines, lineWidths, decor, contentWidth, height };
}
