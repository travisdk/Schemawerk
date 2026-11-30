// Copyright (c) 2026 Henrik Juhl. All rights reserved.
export interface FontSpec {
  readonly size: number;
  readonly weight: number;
}

/** Måler tekstbredde i pixels. Editoren leverer en præcis måler (canvas); kernen et estimat. */
export type TextMeasurer = (text: string, font: FontSpec) => number;

/**
 * Fælles skrifttype, så måling, visning og eksport bruger det samme:
 * platformens egen brugerfladeskrift (SF Pro på macOS, Segoe UI på Windows,
 * brugerens valgte skrift på Linux). Systemskrifter er hintede og tegnes
 * skarpt på skærme med almindelig opløsning, hvad en medfølgende webfont uden
 * hinting ikke gør. Samme liste står som --dmx-font i editorens styles.css.
 */
export const FONT_FAMILY =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", "Noto Sans", Ubuntu, Cantarell, "Helvetica Neue", Arial, sans-serif';

export function cssFont(font: FontSpec): string {
  return `${font.weight} ${font.size}px ${FONT_FAMILY}`;
}

const NARROW = new Set([...'iljtfrI.,;:!|\'"` ()[]']);
const WIDE = new Set([...'mwMWQGOD@%&ÆØæøåÅ']);

/** Deterministisk, let overvurderende estimat; bruges i tests og som fallback. */
export const estimateTextWidth: TextMeasurer = (text, font) => {
  let units = 0;
  for (const ch of text) {
    if (ch === ' ') units += 0.3;
    else if (NARROW.has(ch)) units += 0.34;
    else if (WIDE.has(ch)) units += 0.86;
    else if (ch >= 'A' && ch <= 'Z') units += 0.68;
    else units += 0.56;
  }
  const weightFactor = font.weight >= 600 ? 1.06 : 1;
  return units * font.size * weightFactor;
};

/**
 * Ombryder tekst ved ordgrænser så hver linje højst er maxWidth bred.
 * Ord der i sig selv er for lange, deles på tegnniveau.
 */
export function wrapText(
  text: string,
  maxWidth: number,
  font: FontSpec,
  measure: TextMeasurer = estimateTextWidth,
): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let line = '';
  const pushWord = (word: string) => {
    if (measure(word, font) <= maxWidth) {
      line = word;
      return;
    }
    let chunk = '';
    for (const ch of word) {
      if (chunk && measure(chunk + ch, font) > maxWidth) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    line = chunk;
  };
  for (const word of words) {
    if (!line) {
      pushWord(word);
      continue;
    }
    const candidate = `${line} ${word}`;
    if (measure(candidate, font) <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      pushWord(word);
    }
  }
  if (line) lines.push(line);
  return lines;
}
