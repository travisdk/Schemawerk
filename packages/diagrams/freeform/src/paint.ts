// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ThemeName } from '@schemawerk/core';
import { colorOf, colorPaint, UML_THEME } from '@schemawerk/diagram-common';
import type { Appearance } from './appearance';
import { ICON_GAP, ICON_SIZE } from './measure';

/** Stregens mønster som SVG-`stroke-dasharray` (tykkere streger får længere streger). */
export function dashArray(dash: unknown, width: number): string | undefined {
  if (dash === 'dashed') return `${8 * Math.max(1, width / 2)} ${5 * Math.max(1, width / 2)}`;
  if (dash === 'dotted') return `${width} ${Math.max(3, width * 2.5)}`;
  return undefined;
}

/** En farve for et tema: et palet-id (kant eller fyld) eller en fri hex-farve; ellers `fallback`. */
export function paintFor(
  value: unknown,
  theme: ThemeName,
  part: 'line' | 'fill',
  fallback: string,
): string {
  if (typeof value !== 'string') return fallback;
  const id = colorOf(value);
  if (id) return colorPaint(id, theme)[part];
  return value.startsWith('#') ? value : fallback;
}

export interface NodePaint {
  readonly fill: string;
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly dash: string | undefined;
  readonly opacity: number;
  readonly ink: string;
}

/** Figurens farver og streg i et tema. En tekstboks har ingen fyldfarve, før brugeren giver den en. */
export function nodePaint(a: Appearance, theme: ThemeName, framed: boolean): NodePaint {
  const c = UML_THEME[theme];
  const width = typeof a.strokeWidth === 'number' ? a.strokeWidth : 1.4;
  return {
    fill: a.fill === undefined && !framed ? 'none' : paintFor(a.fill, theme, 'fill', c.surface),
    stroke: paintFor(a.stroke, theme, 'line', c.line),
    strokeWidth: width,
    dash: dashArray(a.dash, width),
    opacity: typeof a.opacity === 'number' ? a.opacity : 1,
    ink: c.ink,
  };
}

export interface TextPlacement {
  readonly x: number;
  readonly firstY: number;
  readonly anchor: 'start' | 'middle' | 'end';
  readonly lineHeight: number;
  readonly fontSize: number;
  readonly iconY: number | null;
  readonly imageY: number | null;
}

/** Hvor teksten (og et ikon over den) står i figurens tekstfelt, efter justering og skriftstørrelse. */
export function placeText(
  area: { x: number; y: number; width: number; height: number },
  lineCount: number,
  hasIcon: boolean,
  a: Appearance,
  imageHeight = 0,
): TextPlacement {
  const fontSize = typeof a.fontSize === 'number' ? a.fontSize : 14;
  const lineHeight = Math.round(fontSize * 1.3);
  const above = imageHeight > 0 ? imageHeight + ICON_GAP : 0;
  const extra = above + (hasIcon ? ICON_SIZE + ICON_GAP : 0);
  const total = lineCount * lineHeight + extra;
  const top =
    a.valign === 'top'
      ? area.y
      : a.valign === 'bottom'
        ? area.y + area.height - total
        : area.y + (area.height - total) / 2;
  const anchor = a.align === 'left' ? 'start' : a.align === 'right' ? 'end' : 'middle';
  const x =
    anchor === 'start' ? area.x : anchor === 'end' ? area.x + area.width : area.x + area.width / 2;
  return {
    x,
    firstY: top + extra + lineHeight / 2,
    anchor,
    lineHeight,
    fontSize,
    iconY: hasIcon ? top + above : null,
    imageY: imageHeight > 0 ? top : null,
  };
}
