// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { FONT_FAMILY, type Rect, type ThemeName } from '@diagrammix/core';
import { round2 } from './geometry';
import type { EndShape, RelationGeometry } from './relations';

/** Neutrale UML-farver, så diagrammerne er rolige og printvenlige. */
export const UML_THEME = {
  light: {
    background: '#fbfaf7',
    surface: '#ffffff',
    header: '#eef3f2',
    ink: '#22252b',
    line: '#3d424b',
    muted: '#6b707a',
    noteFill: '#fbf4dc',
    noteLine: '#b69b52',
  },
  dark: {
    background: '#16181c',
    surface: '#1e2126',
    header: '#243231',
    ink: '#e7e5e0',
    line: '#c4c1ba',
    muted: '#9a9ea7',
    noteFill: '#3a3424',
    noteLine: '#bfa45f',
  },
} as const satisfies Record<ThemeName, Record<string, string>>;

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const DASH = '6 4';

function shapeSvg(shape: EndShape, theme: ThemeName): string {
  if (!shape.path) return '';
  const colors = UML_THEME[theme];
  const fill =
    shape.fill === 'stroke' ? colors.line : shape.fill === 'background' ? colors.surface : 'none';
  return `<path d="${shape.path}" fill="${fill}" stroke="${colors.line}" stroke-width="1.4" stroke-linejoin="round"/>`;
}

function labelSvg(text: string, x: number, y: number, theme: ThemeName, size = 12): string {
  if (!text) return '';
  const colors = UML_THEME[theme];
  return `<text x="${round2(x)}" y="${round2(y)}" text-anchor="middle" dominant-baseline="central" font-size="${size}" fill="${colors.ink}" paint-order="stroke" stroke="${colors.background}" stroke-width="4" stroke-linejoin="round">${escapeXml(text)}</text>`;
}

/** En relation som SVG (linje, ender og tekster). */
export function relationSvg(g: RelationGeometry, theme: ThemeName): string {
  const colors = UML_THEME[theme];
  const dash = g.line === 'dashed' ? ` stroke-dasharray="${DASH}"` : '';
  return [
    `<g>`,
    `<path d="${g.linePath}" fill="none" stroke="${colors.line}" stroke-width="1.4"${dash}/>`,
    shapeSvg(g.sourceShape, theme),
    shapeSvg(g.targetShape, theme),
    labelSvg(g.label, g.labelPoint.x, g.labelPoint.y, theme),
    labelSvg(g.sourceLabel, g.sourceLabelPoint.x, g.sourceLabelPoint.y, theme, 11),
    labelSvg(g.targetLabel, g.targetLabelPoint.x, g.targetLabelPoint.y, theme, 11),
    `</g>`,
  ].join('');
}

/** Åbner et SVG-dokument med baggrund for de givne grænser. */
export function svgOpen(
  bounds: Rect,
  theme: ThemeName,
  padding = 40,
): { open: string; close: string } {
  const width = Math.ceil(bounds.width + padding * 2);
  const height = Math.ceil(bounds.height + padding * 2);
  const x = round2(bounds.x - padding);
  const y = round2(bounds.y - padding);
  return {
    open: [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}" font-family="${escapeXml(FONT_FAMILY)}">`,
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${UML_THEME[theme].background}"/>`,
    ].join('\n'),
    close: '</svg>\n',
  };
}
