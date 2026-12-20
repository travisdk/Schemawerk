// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { estimateTextWidth, type FontSpec, type TextMeasurer } from '@schemawerk/core';
import { shapeTextArea, textShare, type ShapeId } from './geometry';

/**
 * Ombryder tekst ved mellemrum, så hver linje højst er `maxWidth` bred. Et ord deles aldrig, også selv
 * om det er bredere end linjen: så bliver det stående på sin egen linje, og figuren må vokse.
 * Linjeskift i teksten bevares.
 */
export function wrapWords(
  text: string,
  maxWidth: number,
  font: FontSpec,
  measure: TextMeasurer = estimateTextWidth,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter((w) => w.length > 0);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (!line || measure(candidate, font) <= maxWidth) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Den bredeste linje i teksten, målt; bruges til at give figuren en mindste bredde. */
export function widestWord(text: string, font: FontSpec, measure: TextMeasurer): number {
  let widest = 0;
  for (const word of text.split(/\s+/)) widest = Math.max(widest, measure(word, font));
  return widest;
}

export interface FittedShape {
  readonly width: number;
  readonly height: number;
  readonly lines: readonly string[];
}

/**
 * Den mindste størrelse en figur skal have, så teksten står inden for tekstfeltet (som er en andel af
 * figuren). Størrelsen aldrig mindre end `minWidth`×`minHeight`. Linjerne ombrydes til figurens bredde.
 */
export function fitShape(
  id: ShapeId,
  text: string,
  options: {
    readonly font: FontSpec;
    readonly lineHeight: number;
    readonly minWidth: number;
    readonly minHeight: number;
    readonly padding: number;
    readonly maxTextWidth: number;
    /** Ombrydningsbredden, når figurens bredde er valgt af brugeren. */
    readonly textWidth?: number;
    readonly measure?: TextMeasurer;
  },
): FittedShape {
  const measure = options.measure ?? estimateTextWidth;
  const share = textShare(id);
  // Linjerne ombrydes ved maxTextWidth; smalle tekstfelter (rombe, trekant) ombryder lidt før,
  // så figuren ikke bliver meget bredere end høj. Et ord deles aldrig.
  const textWidth =
    options.textWidth ??
    Math.max(
      widestWord(text, options.font, measure),
      options.maxTextWidth * Math.max(share.x, 0.65),
    );
  const lines = wrapWords(text, textWidth, options.font, measure);
  const widest = Math.max(0, ...lines.map((line) => measure(line, options.font)));
  const textHeight = lines.length * options.lineHeight;
  const width = Math.max(options.minWidth, Math.ceil((widest + options.padding * 2) / share.x));
  const height = Math.max(
    options.minHeight,
    Math.ceil((textHeight + options.padding * 2) / share.y),
  );
  return { width, height, lines };
}

/** Tekstfeltet inde i en figur af den størrelse (for at placere linjerne). */
export function textBoxOf(id: ShapeId, width: number, height: number) {
  return shapeTextArea(id, width, height);
}
