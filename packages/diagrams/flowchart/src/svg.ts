// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  EdgeLayout,
  LayoutResult,
  NodeLayout,
  Rect,
  SvgRenderOptions,
  ThemeName,
} from '@schemawerk/core';
import {
  colorPaint,
  escapeXml,
  relationSvg,
  relationTextLayer,
  round2,
  svgOpen,
  UML_THEME,
  type ColorId,
  type RelationGeometry,
} from '@schemawerk/diagram-common';
import { shapeSvg, type ShapeId } from '@schemawerk/shapes';
import { LANE_STYLE } from './constants';
import { ICON_GAP, ICON_SIZE, SHAPE_STYLE } from './measure';

const relationOf = (edge: EdgeLayout): RelationGeometry => edge.data as unknown as RelationGeometry;

function text(at: { x: number; y: number }, value: string, color: string, weight: number): string {
  return `<text x="${round2(at.x)}" y="${round2(at.y)}" font-size="${SHAPE_STYLE.font.size}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" fill="${color}">${escapeXml(value)}</text>`;
}

/** Bane: ramme, titelfelt og navn (lodret i vandrette baner). */
function laneSvg(node: NodeLayout, theme: ThemeName): string {
  const c = UML_THEME[theme];
  const { x, y, width: w, height: h } = node;
  const rows = node.data.axis === 'rows';
  const t = LANE_STYLE.title;
  const r = round2;
  const center = rows ? { x: x + t / 2, y: y + h / 2 } : { x: x + w / 2, y: y + t / 2 };
  const divider = rows
    ? `<line x1="${r(x + t)}" y1="${r(y)}" x2="${r(x + t)}" y2="${r(y + h)}" stroke="${c.divider}" stroke-width="1"/>`
    : `<line x1="${r(x)}" y1="${r(y + t)}" x2="${r(x + w)}" y2="${r(y + t)}" stroke="${c.divider}" stroke-width="1"/>`;
  const name = text(center, String(node.data.title ?? ''), c.ink, LANE_STYLE.font.weight);
  return [
    `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="10" fill="${c.surface}" fill-opacity="0.5" stroke="${c.border}" stroke-width="1.2"/>`,
    divider,
    rows ? `<g transform="rotate(-90 ${r(center.x)} ${r(center.y)})">${name}</g>` : name,
  ].join('\n');
}

/** Ikonet som vektorer i et indlejret <svg>; ukendte ikoner udelades. */
function iconSvg(markup: string, x: number, y: number, color: string): string {
  return `<svg x="${round2(x)}" y="${round2(y)}" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`;
}

/** En figur med ikon og tekst, midt i figurens tekstfelt. */
function shapeNodeSvg(node: NodeLayout, options: SvgRenderOptions): string {
  const c = UML_THEME[options.theme];
  const shape = node.data.shape as ShapeId;
  const color = node.data.color as ColorId | null;
  const paint = color ? colorPaint(color, options.theme) : { fill: c.surface, line: c.line };
  const lines = (node.data.lines as readonly string[] | undefined) ?? [];
  const area = node.data.textArea as Rect;
  const icon = node.data.icon ? options.icons?.get(node.data.icon as string) : undefined;
  const extra = node.data.icon ? ICON_SIZE + ICON_GAP : 0;
  const cx = area.x + area.width / 2;
  const top = area.y + (area.height - lines.length * SHAPE_STYLE.lineHeight - extra) / 2;
  const body = lines.map((line, i) =>
    text(
      { x: cx, y: top + extra + (i + 0.5) * SHAPE_STYLE.lineHeight },
      line,
      c.ink,
      SHAPE_STYLE.font.weight,
    ),
  );
  return [
    `<g data-node="${escapeXml(node.id)}" transform="translate(${round2(node.x)} ${round2(node.y)})">`,
    shapeSvg(shape, node.width, node.height, {
      fill: paint.fill,
      stroke: paint.line,
      strokeWidth: 1.4,
    }),
    ...(icon ? [iconSvg(icon, cx - ICON_SIZE / 2, top, color ? paint.line : c.ink)] : []),
    ...body,
    '</g>',
  ].join('\n');
}

/** Hele diagrammet som SVG: baner, figurer, pile og pilenes tekster. */
export function renderFlowchartSvg(
  _doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const { open, close } = svgOpen(layout.bounds, options.theme, options.padding ?? 48);
  const out = [open];
  const ordered = [...layout.nodes.values()].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  for (const node of ordered)
    out.push(
      node.data.kind === 'lane' ? laneSvg(node, options.theme) : shapeNodeSvg(node, options),
    );
  for (const edge of layout.edges.values()) out.push(relationSvg(relationOf(edge), options.theme));
  out.push(relationTextLayer(layout.edges, relationOf, options.theme), close);
  return out.join('\n');
}
