// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ThemeName } from '@schemawerk/core';
import { FONT_STACK } from './faces';
import { BAND, PT_PER_MM, type PagePlan, type PageSlot } from './plan';

/** Den eksporterede SVG skilt ad: udsnittet, baggrundsfarven og indholdet uden baggrunden. */
export interface DiagramSvg {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly background: string | null;
  readonly inner: string;
}

export function readDiagramSvg(svg: string): DiagramSvg {
  const root = /<svg\b[^>]*viewBox="([^"]+)"[^>]*>/.exec(svg);
  if (!root) throw new Error('The diagram SVG has no viewBox');
  const [x = 0, y = 0, width = 0, height = 0] = (root[1] ?? '').split(/\s+/).map(Number);
  let inner = svg.slice(root.index + root[0].length, svg.lastIndexOf('</svg>'));
  // Alle SVG-eksporter begynder med baggrundsfladen; på papiret er det siden der har farven.
  const background = /^\s*<rect\b[^>]*fill="(#[0-9a-fA-F]{3,8})"[^>]*\/>/.exec(inner);
  if (background) inner = inner.slice(background[0].length);
  return { x, y, width, height, background: background?.[1] ?? null, inner };
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const n = (value: number) => Math.round(value * 1000) / 1000;

export interface PageTexts {
  readonly header: readonly (string | null)[];
  readonly footer: readonly (string | null)[];
}

export interface PageColors {
  readonly theme: ThemeName;
  readonly paper: string;
}

const INK = { light: '#4b5565', dark: '#c3c8d1' } as const;
const DARK_TEXT = '#eceef2';
const FONT_SIZE = 9;

/** Sidehoved eller sidefod: navn til venstre, sidetal i midten og dato til højre. */
function band(
  texts: readonly (string | null)[],
  left: number,
  width: number,
  y: number,
  ink: string,
): string {
  const [name = null, page = null, date = null] = texts;
  const at = (text: string | null, x: number, anchor: string) =>
    text
      ? `<text x="${n(x)}" y="${n(y)}" font-size="${FONT_SIZE}" text-anchor="${anchor}" dominant-baseline="central" fill="${ink}">${escape(text)}</text>`
      : '';
  return (
    at(name, left, 'start') + at(page, left + width / 2, 'middle') + at(date, left + width, 'end')
  );
}

/** Én side som selvstændig SVG i punkt; både PDF, forhåndsvisning og udskrift bygger på den. */
export function composePageSvg(
  diagram: DiagramSvg,
  plan: PagePlan,
  slot: PageSlot,
  margins: { top: number; bottom: number },
  texts: PageTexts,
  colors: PageColors,
): string {
  const { source, target } = slot;
  const ink = INK[colors.theme];
  // Uden fill ville emoji og anden tekst uden farve blive sort på mørkt papir.
  const fill = colors.theme === 'dark' ? ` fill="${DARK_TEXT}"` : '';
  const headerY = margins.top * PT_PER_MM + BAND / 2;
  const footerY = plan.height - margins.bottom * PT_PER_MM - BAND / 2;
  const { x, width } = plan.content;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(plan.width)}pt" height="${n(plan.height)}pt" viewBox="0 0 ${n(plan.width)} ${n(plan.height)}" font-family="${FONT_STACK}">`,
    `<rect x="0" y="0" width="${n(plan.width)}" height="${n(plan.height)}" fill="${colors.paper}"/>`,
    `<svg x="${n(target.x)}" y="${n(target.y)}" width="${n(target.width)}" height="${n(target.height)}" viewBox="${n(diagram.x + source.x)} ${n(diagram.y + source.y)} ${n(source.width)} ${n(source.height)}" overflow="hidden"${fill}>`,
    diagram.inner,
    '</svg>',
    band(texts.header, x, width, headerY, ink),
    band(texts.footer, x, width, footerY, ink),
    '</svg>',
  ].join('\n');
}
