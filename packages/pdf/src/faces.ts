// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { AssetId } from './assets';

export type FaceId = Exclude<AssetId, 'webp'>;

/** Skriftsnittene som CSS kender dem i forhåndsvisning og udskrift. */
export const FACES: Record<FaceId, { family: string; weight: number; style: 'normal' | 'italic' }> =
  {
    regular: { family: 'Schemawerk Sans', weight: 400, style: 'normal' },
    semibold: { family: 'Schemawerk Sans', weight: 600, style: 'normal' },
    bold: { family: 'Schemawerk Sans', weight: 700, style: 'normal' },
    italic: { family: 'Schemawerk Sans', weight: 400, style: 'italic' },
    semibolditalic: { family: 'Schemawerk Sans', weight: 600, style: 'italic' },
    math: { family: 'Schemawerk Math', weight: 400, style: 'normal' },
    symbols: { family: 'Schemawerk Symbols', weight: 400, style: 'normal' },
    emoji: { family: 'Schemawerk Emoji', weight: 400, style: 'normal' },
  };

export const FONT_STACK =
  "'Schemawerk Sans', 'Schemawerk Math', 'Schemawerk Symbols', 'Schemawerk Emoji', sans-serif";

/** Reserveskrifterne i den rækkefølge de prøves, når Noto Sans mangler et tegn. */
export const FALLBACKS: readonly FaceId[] = ['math', 'symbols', 'emoji'];

export function faceFor(weight: number, italic: boolean): FaceId {
  if (italic) return weight >= 600 ? 'semibolditalic' : 'italic';
  if (weight >= 700) return 'bold';
  return weight >= 500 ? 'semibold' : 'regular';
}
