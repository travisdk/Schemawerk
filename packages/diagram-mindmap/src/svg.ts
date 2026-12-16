// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  FONT_FAMILY,
  type DiagramDocument,
  type LayoutResult,
  type NodeLayout,
  type SvgRenderOptions,
} from '@schemawerk/core';
import { paletteColor, THEME_COLORS } from './constants';
import { branchPath, mindMapEdgeData, mindMapNodeData } from './layout';
import type { MindMapNodeData } from './layout-types';
import { decorLineSvg } from './decor-svg';
import { IMAGE_GAP } from './image';
import { edgeStrokeWidth, escapeXml, r } from './svg-util';
import { nodeFrameSvg, nodeImageSvg } from './svg-node';

export { escapeXml };

/** Tegner mind mappet som en selvstændig SVG-fil ud fra layoutet. */
export function renderMindMapSvg(
  doc: DiagramDocument,
  layout: LayoutResult,
  options: SvgRenderOptions,
): string {
  const theme = THEME_COLORS[options.theme];
  const padding = options.padding ?? 32;
  const { bounds } = layout;
  const width = Math.ceil(bounds.width + padding * 2);
  const height = Math.ceil(bounds.height + padding * 2);
  const tone = (id: string | null) => {
    const c = paletteColor(id);
    return c ? c[options.theme] : theme.muted;
  };
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${r(bounds.x - padding)} ${r(bounds.y - padding)} ${width} ${height}" font-family="${escapeXml(FONT_FAMILY)}">`,
    `<rect x="${r(bounds.x - padding)}" y="${r(bounds.y - padding)}" width="${width}" height="${height}" fill="${theme.background}"/>`,
    edgesSvg(layout, tone),
    ...[...layout.nodes.values()].map((node) => nodeSvg(doc, node, options, tone)),
    '</svg>',
  ];
  return `${out.join('\n')}\n`;
}

/** Forgreningerne, tegnet under noderne. */
function edgesSvg(layout: LayoutResult, tone: (id: string | null) => string): string {
  const paths = [...layout.edges.values()].map((edge) => {
    const data = mindMapEdgeData(edge);
    return `<path d="${branchPath(edge.sourcePoint, edge.targetPoint, data.vertical)}" stroke="${tone(data.color)}" stroke-width="${edgeStrokeWidth(data.depth)}"/>`;
  });
  return ['<g fill="none" stroke-linecap="round">', ...paths, '</g>'].join('\n');
}

/** Én node: ramme, billede, ikoner og markører, tekst og foldningsmærket. */
function nodeSvg(
  doc: DiagramDocument,
  node: NodeLayout,
  options: SvgRenderOptions,
  tone: (id: string | null) => string,
): string {
  const theme = THEME_COLORS[options.theme];
  const data = mindMapNodeData(node);
  const color = tone(data.color);
  const textArea = {
    x: node.x + (data.side === 'left' ? data.badgeWidth : 0),
    width: node.width - data.badgeWidth,
  };
  const out = [`<g data-node="${escapeXml(node.id)}">`];
  const frame = nodeFrameSvg(node, data, theme, color);
  out.push(frame.markup);
  const { fill, anchor } = frame;
  const textX = anchor === 'middle' ? textArea.x + textArea.width / 2 : textArea.x + data.paddingX;
  const imageMarkup = nodeImageSvg(doc, node, data);
  if (imageMarkup) out.push(imageMarkup);
  const image = data.image;
  const textTop =
    node.y + data.paddingY + (image ? image.height + (data.lines.length > 0 ? IMAGE_GAP : 0) : 0);
  const decor = decorLineSvg({
    items: data.decor,
    hasText: data.lines.length > 0,
    firstLineWidth: data.firstLineWidth,
    lineHeight: data.lineHeight,
    textTop,
    textX,
    anchor,
    area: textArea,
    colors: { ink: fill, paper: theme.background },
    icons: options.icons,
  });
  if (decor.markup) out.push(decor.markup);
  data.lines.forEach((line, i) => {
    const y = textTop + data.lineHeight * (i + 0.5);
    const x = i === 0 ? decor.firstX : textX;
    const lineAnchor = i === 0 ? decor.firstAnchor : anchor;
    out.push(
      `<text x="${r(x)}" y="${r(y)}" dominant-baseline="central" text-anchor="${lineAnchor}" font-size="${data.font.size}" font-weight="${data.font.weight}" fill="${fill}">${escapeXml(line)}</text>`,
    );
  });
  if (data.collapsed) out.push(foldMarkSvg(node, data, color, theme.background));
  out.push('</g>');
  return out.join('\n');
}

/** Tallet på en foldet gren (cirklen i den side noden åbner mod). */
function foldMarkSvg(
  node: NodeLayout,
  data: MindMapNodeData,
  color: string,
  paper: string,
): string {
  const cx = data.side === 'left' ? node.x + 12 : node.x + node.width - 12;
  const cy = node.y + node.height / 2;
  return [
    `<circle cx="${r(cx)}" cy="${r(cy)}" r="10" fill="${color}"/>`,
    `<text x="${r(cx)}" y="${r(cy)}" dominant-baseline="central" text-anchor="middle" font-size="10" font-weight="700" fill="${paper}">${data.hiddenCount}</text>`,
  ].join('\n');
}
