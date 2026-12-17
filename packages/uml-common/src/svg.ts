// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { FONT_FAMILY, type EdgeLayout, type Rect, type ThemeName } from '@schemawerk/core';
import { round2 } from './geometry';
import type { EndShape, RelationGeometry } from './relations';

/**
 * UML-farverne. CSS-variablerne i react/uml.css skal have samme værdier
 * (tjekkes af en test), så lærredet og eksporten ser ens ud.
 */
export const UML_THEME = {
  light: {
    background: '#f7f8fa',
    surface: '#ffffff',
    header: '#e7f3f0',
    headerInterface: '#e6eefb',
    headerEnum: '#fbf1dd',
    ink: '#18202e',
    line: '#4b5565',
    border: '#9aa4b2',
    divider: '#dde2e8',
    muted: '#667085',
    tint: '#eef7f5',
    noteFill: '#fdf6dc',
    noteLine: '#d4b04f',
  },
  dark: {
    background: '#111318',
    surface: '#1b1e24',
    header: '#1d3431',
    headerInterface: '#1e2a40',
    headerEnum: '#382d18',
    ink: '#eceef2',
    line: '#b5bcc8',
    border: '#4f5867',
    divider: '#2d333c',
    muted: '#98a2b3',
    tint: '#1b2b29',
    noteFill: '#38311f',
    noteLine: '#a88a3c',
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

/** En relations linje og ender som SVG; teksterne skrives for sig, oven på elementerne. */
export function relationSvg(g: RelationGeometry, theme: ThemeName): string {
  const colors = UML_THEME[theme];
  const dash = g.line === 'dashed' ? ` stroke-dasharray="${DASH}"` : '';
  return [
    `<g>`,
    `<path d="${g.linePath}" fill="none" stroke="${colors.line}" stroke-width="1.4"${dash}/>`,
    shapeSvg(g.sourceShape, theme),
    shapeSvg(g.targetShape, theme),
    `</g>`,
  ].join('');
}

/** Relationens tekster. Skrives efter alle elementer, så intet dækker dem. */
function relationLabelsSvg(g: RelationGeometry, theme: ThemeName): string {
  return [
    labelSvg(g.label, g.labelPoint.x, g.labelPoint.y, theme),
    labelSvg(g.sourceLabel, g.sourceLabelPoint.x, g.sourceLabelPoint.y, theme, 11),
    labelSvg(g.targetLabel, g.targetLabelPoint.x, g.targetLabelPoint.y, theme, 11),
  ].join('');
}

/** Tekstlaget for alle relationer; `geometry` giver `undefined` for dem uden relationstekster. */
export function relationTextLayer(
  edges: ReadonlyMap<string, EdgeLayout>,
  geometry: (edge: EdgeLayout) => RelationGeometry | undefined,
  theme: ThemeName,
): string {
  return [...edges.values()]
    .map((edge) => {
      const g = geometry(edge);
      return g ? relationLabelsSvg(g, theme) : '';
    })
    .join('');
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
