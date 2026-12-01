// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  FONT_FAMILY,
  type DiagramDocument,
  type LayoutResult,
  type SvgRenderOptions,
} from '@schemawerk/core';
import { paletteColor, THEME_COLORS } from './constants';
import { branchPath, mindMapEdgeData, mindMapNodeData } from './layout';
import { IMAGE_GAP } from './image';

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function edgeStrokeWidth(depth: number): number {
  return depth <= 1 ? 3 : depth === 2 ? 2.2 : 1.6;
}

const r = (n: number) => Math.round(n * 100) / 100;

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
  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${r(bounds.x - padding)} ${r(bounds.y - padding)} ${width} ${height}" font-family="${escapeXml(FONT_FAMILY)}">`,
  );
  out.push(
    `<rect x="${r(bounds.x - padding)}" y="${r(bounds.y - padding)}" width="${width}" height="${height}" fill="${theme.background}"/>`,
  );
  out.push('<g fill="none" stroke-linecap="round">');
  for (const edge of layout.edges.values()) {
    const data = mindMapEdgeData(edge);
    out.push(
      `<path d="${branchPath(edge.sourcePoint, edge.targetPoint)}" stroke="${tone(data.color)}" stroke-width="${edgeStrokeWidth(data.depth)}"/>`,
    );
  }
  out.push('</g>');

  for (const node of layout.nodes.values()) {
    const data = mindMapNodeData(node);
    const color = tone(data.color);
    const textArea = {
      x: node.x + (data.side === 'left' ? data.badgeWidth : 0),
      width: node.width - data.badgeWidth,
    };
    let fill: string = theme.ink;
    let anchor: 'middle' | 'start' = 'middle';
    out.push(`<g data-node="${escapeXml(node.id)}">`);
    if (data.variant === 'root') {
      out.push(
        `<rect x="${r(node.x)}" y="${r(node.y)}" width="${r(node.width)}" height="${r(node.height)}" rx="${r(node.height / 2)}" fill="${theme.rootFill}"/>`,
      );
      fill = theme.rootInk;
    } else if (data.variant === 'branch') {
      out.push(
        `<rect x="${r(node.x + 0.75)}" y="${r(node.y + 0.75)}" width="${r(node.width - 1.5)}" height="${r(node.height - 1.5)}" rx="10" fill="${color}" fill-opacity="0.13" stroke="${color}" stroke-width="1.5"/>`,
      );
    } else {
      anchor = 'start';
      out.push(
        `<line x1="${r(node.x)}" y1="${r(node.y + node.height)}" x2="${r(node.x + node.width)}" y2="${r(node.y + node.height)}" stroke="${color}" stroke-width="${edgeStrokeWidth(data.depth)}" stroke-linecap="round"/>`,
      );
    }
    const textX =
      anchor === 'middle' ? textArea.x + textArea.width / 2 : textArea.x + data.paddingX;
    // Billedet står øverst i noden (centreret); teksten følger under det.
    const image = data.image;
    const asset = image ? doc.assets?.[image.id] : undefined;
    if (image && asset) {
      const x = node.x + (node.width - image.width) / 2;
      const y = node.y + data.paddingY;
      out.push(
        `<image href="data:${asset.mime};base64,${asset.data}" x="${r(x)}" y="${r(y)}" width="${image.width}" height="${image.height}" preserveAspectRatio="xMidYMid meet"/>`,
      );
    }
    const textTop =
      node.y + data.paddingY + (image ? image.height + (data.lines.length > 0 ? IMAGE_GAP : 0) : 0);
    data.lines.forEach((line, i) => {
      const y = textTop + data.lineHeight * (i + 0.5);
      out.push(
        `<text x="${r(textX)}" y="${r(y)}" dominant-baseline="central" text-anchor="${anchor}" font-size="${data.font.size}" font-weight="${data.font.weight}" fill="${fill}">${escapeXml(line)}</text>`,
      );
    });
    if (data.collapsed) {
      const cx = data.side === 'left' ? node.x + 12 : node.x + node.width - 12;
      const cy = node.y + node.height / 2;
      out.push(`<circle cx="${r(cx)}" cy="${r(cy)}" r="10" fill="${color}"/>`);
      out.push(
        `<text x="${r(cx)}" y="${r(cy)}" dominant-baseline="central" text-anchor="middle" font-size="10" font-weight="700" fill="${theme.background}">${data.hiddenCount}</text>`,
      );
    }
    out.push('</g>');
  }
  out.push('</svg>');
  return `${out.join('\n')}\n`;
}
