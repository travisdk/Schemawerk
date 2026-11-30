// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Cardinality } from './constants';

/**
 * Crow's foot som tekst, som Mermaid og PlantUML skriver det: to tegn ved
 * hver ende af linjen. Venstre ende vender "udad" (`}o`), højre ende "indad"
 * (`o{`).
 */
const LEFT: Record<Cardinality, string> = {
  one: '||',
  'zero-or-one': '|o',
  'one-or-more': '}|',
  'zero-or-more': '}o',
};

const RIGHT: Record<Cardinality, string> = {
  one: '||',
  'zero-or-one': 'o|',
  'one-or-more': '|{',
  'zero-or-more': 'o{',
};

export function cardinalityToken(c: Cardinality, side: 'left' | 'right'): string {
  return side === 'left' ? LEFT[c] : RIGHT[c];
}

/**
 * Læser de to tegn tolerant (begge retninger): klo (`{` eller `}`) betyder
 * mange, `o` betyder at nul er tilladt. null hvis tegnene ikke er crow's foot.
 */
export function cardinalityFromToken(token: string): Cardinality | null {
  if (!/^[|o{}]{2}$/.test(token)) return null;
  const many = /[{}]/.test(token);
  const zero = token.includes('o');
  if (many) return zero ? 'zero-or-more' : 'one-or-more';
  return zero ? 'zero-or-one' : 'one';
}

/** En relationslinje: `A <venstre><linje><højre> B [: tekst]`, linjen `--` eller `..`. */
export const RELATION_LINE =
  /^("[^"]*"|[^\s"{}:]+)\s+([|o{}]{2})(-{2,}|\.{2,})([|o{}]{2})\s+("[^"]*"|[^\s"{}:]+)\s*(?::\s*(.*))?$/;

export const unquote = (value: string) =>
  value.length >= 2 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value;
