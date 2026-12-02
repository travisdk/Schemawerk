// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, NodeLayout } from '@schemawerk/core';
import type { MindMapNodeData } from './layout';
import type { THEME_COLORS } from './constants';
import { edgeStrokeWidth, escapeXml, r } from './svg-util';

export type ThemeColors = (typeof THEME_COLORS)[keyof typeof THEME_COLORS];

/** Rammen om et emne efter variant (rod, gren eller blad) og farven på de rammer der har den. */
export function nodeFrameSvg(
  node: NodeLayout,
  data: MindMapNodeData,
  theme: ThemeColors,
  color: string,
): { markup: string; fill: string; anchor: 'middle' | 'start' } {
  if (data.variant === 'root')
    return {
      markup: `<rect x="${r(node.x)}" y="${r(node.y)}" width="${r(node.width)}" height="${r(node.height)}" rx="${r(node.height / 2)}" fill="${theme.rootFill}"/>`,
      fill: theme.rootInk,
      anchor: 'middle',
    };
  if (data.variant === 'branch')
    return {
      markup: `<rect x="${r(node.x + 0.75)}" y="${r(node.y + 0.75)}" width="${r(node.width - 1.5)}" height="${r(node.height - 1.5)}" rx="10" fill="${color}" fill-opacity="0.13" stroke="${color}" stroke-width="1.5"/>`,
      fill: theme.ink,
      anchor: 'middle',
    };
  return {
    markup: `<line x1="${r(node.x)}" y1="${r(node.y + node.height)}" x2="${r(node.x + node.width)}" y2="${r(node.y + node.height)}" stroke="${color}" stroke-width="${edgeStrokeWidth(data.depth)}" stroke-linecap="round"/>`,
    fill: theme.ink,
    anchor: 'start',
  };
}

/** Billedet står øverst i noden (centreret); teksten følger under det. Tomt når der ingen billede er. */
export function nodeImageSvg(
  doc: DiagramDocument,
  node: NodeLayout,
  data: MindMapNodeData,
): string {
  const image = data.image;
  const asset = image ? doc.assets?.[image.id] : undefined;
  if (!image || !asset) return '';
  const x = node.x + (node.width - image.width) / 2;
  const y = node.y + data.paddingY;
  return `<image href="data:${asset.mime};base64,${asset.data}" x="${r(x)}" y="${r(y)}" width="${image.width}" height="${image.height}" preserveAspectRatio="xMidYMid meet"/>`;
}
