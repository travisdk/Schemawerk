// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { emojiRef, isMarkerId, type DiagramNode, type JsonObject } from '@schemawerk/core';
import { markerForName, markerNameIn, normalizeName } from './icon-table';

/**
 * Emojis som ikoner i tekstformater (Markdown og OPML): de står først i teksten, adskilt af et mellemrum.
 * Markører skrives som deres emoji; et Lucide-ikon har ingen emoji og udelades (advarsel ved eksport).
 */

const EMOJI =
  /^(?:\d\uFE0F?\u20E3|\p{Extended_Pictographic}|\p{Emoji_Presentation})(?:\uFE0F|\u200D|\u20E3)*/u;
const MAX_LEADING = 8;

/** Emojien for et element: markører og emoji-ikoner i rækkefølgen (ikoner først). */
export function decorEmojis(node: DiagramNode | undefined): string[] {
  const icons = Array.isArray(node?.data.icons) ? (node?.data.icons as unknown[]) : [];
  const emojis: string[] = [];
  for (const ref of icons) {
    if (typeof ref === 'string' && ref.startsWith('emoji:')) emojis.push(ref.slice(6));
  }
  const markers = Array.isArray(node?.data.markers) ? (node?.data.markers as unknown[]) : [];
  for (const id of markers) {
    if (!isMarkerId(id)) continue;
    const emoji = markerNameIn('markdown', id);
    if (emoji) emojis.push(emoji);
  }
  return emojis;
}

/** Teksten med emojierne foran: "🚩 Titel". */
export function withEmojis(text: string, emojis: readonly string[]): string {
  return emojis.length > 0 ? `${emojis.join(' ')} ${text}` : text;
}

export interface SplitText {
  readonly text: string;
  readonly icons: string[];
  readonly markers: string[];
}

/**
 * Tager emojis fra starten af en tekst. Kendte markør-emojis bliver markører; andre emojis bliver
 * emoji-ikoner (i den rækkefølge de står). Tekst uden emoji røres ikke.
 */
export function splitLeadingEmojis(input: string): SplitText {
  let rest = input.trimStart();
  const icons: string[] = [];
  const markers: string[] = [];
  while (icons.length + markers.length < MAX_LEADING) {
    const match = EMOJI.exec(rest);
    if (!match) break;
    const emoji = match[0];
    const after = rest.slice(emoji.length);
    if (after !== '' && !after.startsWith(' ')) break;
    const marker = markerForName('markdown', normalizeName(emoji));
    if (marker) markers.push(marker);
    else icons.push(emojiRef(emoji));
    rest = after.trimStart();
  }
  return { text: rest, icons, markers };
}

/** Node-data for ikoner og markører fra en split (tomt objekt når der ingen er). */
export function decorDataOf(split: SplitText): JsonObject {
  return {
    ...(split.icons.length > 0 ? { icons: split.icons } : {}),
    ...(split.markers.length > 0 ? { markers: split.markers } : {}),
  };
}
