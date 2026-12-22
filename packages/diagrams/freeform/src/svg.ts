// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  DiagramDocument,
  EdgeLayout,
  LayoutResult,
  NodeImage,
  NodeLayout,
  Point,
  Rect,
  SvgRenderOptions,
  ThemeName,
} from '@schemawerk/core';
import { shapeSvg, type ShapeId } from '@schemawerk/shapes';
import { escapeXml, round2, svgOpen, UML_THEME, type EndShape } from '@schemawerk/diagram-common';
import type { Appearance } from './appearance';
import { ICON_SIZE } from './measure';
import { dashArray, nodePaint, paintFor, placeText, type TextPlacement } from './paint';

const appearanceOfLayout = (data: Readonly<Record<string, unknown>>): Appearance =>
  (data.appearance as Appearance | undefined) ?? {};

const fontAttrs = (a: Appearance, size: number) =>
  `font-size="${size}" font-weight="${a.bold === true ? 700 : 400}"${a.italic === true ? ' font-style="italic"' : ''}`;

function iconSvg(
  markup: string,
  x: number,
  y: number,
  size: number,
  color: string,
  width = 1.8,
): string {
  return `<svg x="${round2(x)}" y="${round2(y)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`;
}

/** Billedet midt over teksten (eller til den side, teksten står). */
function imageSvg(doc: DiagramDocument, image: NodeImage, place: TextPlacement): string {
  const asset = doc.assets?.[image.id];
  if (!asset) return '';
  const offset = place.anchor === 'start' ? 0 : place.anchor === 'end' ? 1 : 0.5;
  const x = round2(place.x - offset * image.width);
  return `<image href="data:${asset.mime};base64,${asset.data}" x="${x}" y="${round2(place.imageY ?? 0)}" width="${image.width}" height="${image.height}" preserveAspectRatio="xMidYMid meet"/>`;
}

/** Billedet og ikonet over teksten. */
function mediaSvg(
  doc: DiagramDocument,
  node: NodeLayout,
  options: SvgRenderOptions,
  place: TextPlacement,
  ink: string,
): string[] {
  const image = node.data.image as NodeImage | null;
  const icon = node.data.icon ? options.icons?.get(node.data.icon as string) : undefined;
  const offset = place.anchor === 'start' ? 0 : place.anchor === 'end' ? 1 : 0.5;
  return [
    ...(image && place.imageY !== null ? [imageSvg(doc, image, place)] : []),
    ...(icon && place.iconY !== null
      ? [iconSvg(icon, place.x - offset * ICON_SIZE, place.iconY, ICON_SIZE, ink)]
      : []),
  ];
}

function shapeNode(doc: DiagramDocument, node: NodeLayout, options: SvgRenderOptions): string {
  const a = appearanceOfLayout(node.data);
  const shape = node.data.shape as ShapeId;
  const framed = shape !== 'text';
  const paint = nodePaint(a, options.theme, framed);
  const lines = (node.data.lines as readonly string[]) ?? [];
  const image = node.data.image as NodeImage | null;
  const place = placeText(
    node.data.textArea as Rect,
    lines.length,
    Boolean(node.data.icon),
    a,
    image?.height ?? 0,
  );
  const text = lines.map(
    (line, i) =>
      `<text x="${round2(place.x)}" y="${round2(place.firstY + i * place.lineHeight)}" ${fontAttrs(a, place.fontSize)} text-anchor="${place.anchor}" dominant-baseline="central" fill="${paint.ink}">${escapeXml(line)}</text>`,
  );
  return [
    `<g data-node="${escapeXml(node.id)}" transform="translate(${round2(node.x)} ${round2(node.y)})"${paint.opacity < 1 ? ` opacity="${paint.opacity}"` : ''}>`,
    shapeSvg(shape, node.width, node.height, {
      fill: paint.fill,
      stroke: shape === 'text' && a.stroke === undefined ? 'none' : paint.stroke,
      strokeWidth: paint.strokeWidth,
      ...(paint.dash ? { dash: paint.dash } : {}),
    }),
    ...mediaSvg(doc, node, options, place, paint.ink),
    ...text,
    '</g>',
  ].join('\n');
}

function iconNode(node: NodeLayout, options: SvgRenderOptions): string {
  const a = appearanceOfLayout(node.data);
  const markup = node.data.icon ? options.icons?.get(node.data.icon as string) : undefined;
  if (!markup) return '';
  const color = paintFor(a.stroke, options.theme, 'line', UML_THEME[options.theme].ink);
  const width = typeof a.strokeWidth === 'number' ? a.strokeWidth : 1.8;
  const open = `<g data-node="${escapeXml(node.id)}"${typeof a.opacity === 'number' && a.opacity < 1 ? ` opacity="${a.opacity}"` : ''}>`;
  return `${open}${iconSvg(markup, node.x, node.y, node.width, color, width)}</g>`;
}

function endSvg(shape: EndShape, color: string, background: string, width: number): string {
  if (!shape.path) return '';
  const fill = shape.fill === 'stroke' ? color : shape.fill === 'background' ? background : 'none';
  return `<path d="${shape.path}" fill="${fill}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`;
}

function lineSvg(edge: EdgeLayout, theme: ThemeName): string {
  const a = appearanceOfLayout(edge.data);
  const c = UML_THEME[theme];
  const color = paintFor(a.stroke, theme, 'line', c.line);
  const width = typeof a.strokeWidth === 'number' ? a.strokeWidth : 1.4;
  const dash = dashArray(edge.data.dash, width);
  const round = edge.data.dash === 'dotted' ? ' stroke-linecap="round"' : '';
  const opacity = typeof a.opacity === 'number' && a.opacity < 1 ? ` opacity="${a.opacity}"` : '';
  return [
    `<g data-edge="${escapeXml(edge.id)}"${opacity}>`,
    `<path d="${edge.data.path as string}" fill="none" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}${round} stroke-linejoin="round"/>`,
    endSvg(edge.data.sourceShape as EndShape, color, c.background, width),
    endSvg(edge.data.targetShape as EndShape, color, c.background, width),
    '</g>',
  ].join('');
}

/** Linjernes tekster, oven på alt andet, med en halo i baggrundsfarven så de kan læses. */
function labelSvg(edge: EdgeLayout, theme: ThemeName): string {
  const label = edge.data.label as string;
  if (!label) return '';
  const a = appearanceOfLayout(edge.data);
  const c = UML_THEME[theme];
  const at = edge.data.labelPoint as Point;
  const size = typeof a.fontSize === 'number' ? a.fontSize : 12;
  return `<text x="${round2(at.x)}" y="${round2(at.y)}" ${fontAttrs(a, size)} text-anchor="middle" dominant-baseline="central" fill="${c.ink}" paint-order="stroke" stroke="${c.background}" stroke-width="4" stroke-linejoin="round">${escapeXml(label)}</text>`;
}

/** Hele diagrammet som SVG: figurer og ikoner i tegnerækkefølge, linjer, og linjernes tekster. */
export function renderFreeformSvg(
  doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const { open, close } = svgOpen(layout.bounds, options.theme, options.padding ?? 48);
  const out = [open];
  for (const node of doc.nodes) {
    const laid = layout.nodes.get(node.id);
    if (laid?.data.kind === 'shape') out.push(shapeNode(doc, laid, options));
    else if (laid?.data.kind === 'icon') out.push(iconNode(laid, options));
  }
  const edges = [...layout.edges.values()];
  for (const edge of edges) out.push(lineSvg(edge, options.theme));
  for (const edge of edges) out.push(labelSvg(edge, options.theme));
  out.push(close);
  return out.filter(Boolean).join('\n');
}
