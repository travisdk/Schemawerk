// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramFragment, Point } from '@schemawerk/core';

/**
 * Udklipsholder for diagramelementer, delt mellem editorer i samme vindue.
 * Kopien skrives også (som JSON) til systemets udklipsholder når det tillades,
 * så den kan indsættes i et andet vindue.
 */
export interface ClipboardEntry {
  readonly fragment: DiagramFragment;
  readonly text: string;
  /** Antal indsættelser af netop denne kopi (giver forskydningen). */
  pastes: number;
}

export const FRAGMENT_MARKER = 'schemawerkFragment';
/** Forskydning pr. indsættelse, så kopier ikke lægges oven i hinanden. */
export const PASTE_OFFSET = 20;

let entry: ClipboardEntry | null = null;

/** Den aktuelle kopi (null når udklipsholderen er tom). */
export function clipboardEntry(): ClipboardEntry | null {
  return entry;
}

/** Gemmer et udsnit og returnerer teksten der skrives til systemets udklipsholder. */
export function storeFragment(fragment: DiagramFragment): string {
  const text = JSON.stringify({ [FRAGMENT_MARKER]: fragment });
  entry = { fragment, text, pastes: 0 };
  return text;
}

/** Læser et udsnit fra tekst; andet end editorens markerede JSON giver null. */
export function parseFragment(text: string): DiagramFragment | null {
  if (!text.includes(FRAGMENT_MARKER)) return null;
  try {
    const value = JSON.parse(text) as { [FRAGMENT_MARKER]?: DiagramFragment };
    const fragment = value[FRAGMENT_MARKER];
    return fragment && Array.isArray(fragment.nodes) && Array.isArray(fragment.edges)
      ? fragment
      : null;
  } catch {
    return null;
  }
}

/**
 * Udsnittet der indsættes for en tekst fra systemets udklipsholder: editorens egen kopi,
 * når teksten er den samme (så den ikke skal læses igen), ellers det der står i teksten.
 */
export function fragmentForPaste(text: string): DiagramFragment | null {
  if (entry && entry.text === text) return entry.fragment;
  return parseFragment(text);
}

/**
 * Forskydningen ved indsættelse uden angivet sted: hver indsættelse af samme kopi
 * rykker et trin, en ny kopi starter forfra.
 */
export function nextPasteOffset(fragment: DiagramFragment): Point {
  const step = entry && entry.fragment === fragment ? ++entry.pastes : 1;
  return { x: PASTE_OFFSET * step, y: PASTE_OFFSET * step };
}

/** Nulstiller udklipsholderen (bruges i tests). */
export function clearClipboard(): void {
  entry = null;
}
