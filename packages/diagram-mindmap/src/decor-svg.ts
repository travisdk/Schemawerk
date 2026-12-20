// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { parseIcon } from '@schemawerk/core';
import {
  DECOR_GAP,
  DECOR_SIZE,
  DECOR_TEXT_GAP,
  decorWidth,
  markerGlyphs,
  type DecorItem,
  type Glyph,
} from './decor';

const r = (n: number) => Math.round(n * 100) / 100;

function glyphSvg(glyph: Glyph, x: number, y: number): string {
  const at = `transform="translate(${r(x)} ${r(y)})"`;
  switch (glyph.kind) {
    case 'circle':
      return `<circle cx="${r(glyph.cx)}" cy="${r(glyph.cy)}" r="${glyph.r}" fill="${glyph.fill ?? 'none'}"${
        glyph.stroke ? ` stroke="${glyph.stroke}" stroke-width="${glyph.strokeWidth ?? 1}"` : ''
      } ${at}/>`;
    case 'path':
      return `<path d="${glyph.d}" fill="${glyph.fill ?? 'none'}"${
        glyph.stroke
          ? ` stroke="${glyph.stroke}" stroke-width="${glyph.strokeWidth ?? 1}" stroke-linecap="round"`
          : ''
      } ${at}/>`;
    case 'text':
      return `<text x="${r(glyph.x)}" y="${r(glyph.y)}" dominant-baseline="central" text-anchor="middle" font-size="${glyph.size}" font-weight="700" fill="${glyph.fill}" ${at}>${glyph.text.replace(/[<&]/g, '')}</text>`;
  }
}

/**
 * SVG for ikon- og markørrækken, startende ved (x, y) øverst til venstre. `icons` er geometrien pr. ikon-streng
 * (navn → indhold i et 24×24-felt); ukendte ikoner tegnes ikke.
 */
export function decorRowSvg(
  items: readonly DecorItem[],
  x: number,
  y: number,
  colors: { readonly ink: string; readonly paper: string },
  icons: ReadonlyMap<string, string> | undefined,
): string {
  return items
    .map((item, i) => {
      const left = x + i * (DECOR_SIZE + DECOR_GAP);
      if (item.kind === 'marker')
        return markerGlyphs(item.id, colors.ink, colors.paper)
          .map((g) => glyphSvg(g, left, y))
          .join('');
      const icon = parseIcon(item.ref);
      const markup = icon && icon.kind !== 'emoji' ? icons?.get(item.ref) : undefined;
      if (markup) {
        const scale = DECOR_SIZE / 24;
        return `<g fill="none" stroke="${colors.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(${r(left)} ${r(y)}) scale(${r(scale)})">${markup}</g>`;
      }
      if (icon?.kind === 'emoji')
        return `<text x="${r(left + DECOR_SIZE / 2)}" y="${r(y + DECOR_SIZE / 2)}" dominant-baseline="central" text-anchor="middle" font-size="${DECOR_SIZE - 2}">${icon.text.replace(/[<&]/g, '')}</text>`;
      return '';
    })
    .join('');
}

export interface DecorLineInput {
  readonly items: readonly DecorItem[];
  readonly hasText: boolean;
  readonly firstLineWidth: number;
  readonly lineHeight: number;
  readonly textTop: number;
  readonly textX: number;
  readonly anchor: string;
  readonly area: { readonly x: number; readonly width: number };
  readonly colors: { readonly ink: string; readonly paper: string };
  readonly icons: ReadonlyMap<string, string> | undefined;
}

export interface DecorLine {
  /** SVG for rækken (tom uden ikoner og markører). */
  readonly markup: string;
  /** Hvor første tekstlinje starter, når rækken står foran den. */
  readonly firstX: number;
  readonly firstAnchor: string;
}

/**
 * Ikonrækken foran første tekstlinje. Rækken centreres når teksten er centreret, og teksten flyttes
 * hen efter den. Uden tekst står rækken øverst i teksten. Uden ikoner er resultatet det samme som før.
 */
export function decorLineSvg(input: DecorLineInput): DecorLine {
  const { items, hasText, lineHeight, textTop, textX, anchor, area } = input;
  const decorW = decorWidth(items);
  if (decorW === 0) return { markup: '', firstX: textX, firstAnchor: anchor };
  const rowWidth = decorW + (hasText ? DECOR_TEXT_GAP : 0) + input.firstLineWidth;
  const rowStart = anchor === 'middle' ? area.x + (area.width - rowWidth) / 2 : textX;
  const y = hasText ? textTop + lineHeight / 2 - DECOR_SIZE / 2 : textTop;
  return {
    markup: decorRowSvg(items, rowStart, y, input.colors, input.icons),
    firstX: rowStart + decorW + DECOR_TEXT_GAP,
    firstAnchor: 'start',
  };
}
