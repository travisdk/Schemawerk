// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode, JsonObject } from '@schemawerk/core';
import { SHAPE_IDS, type ShapeId } from '@schemawerk/shapes';
import { colorOf } from '@schemawerk/diagram-common';
import {
  ALIGNS,
  DASHES,
  DEFAULT_SHAPE,
  END_KINDS,
  ICON_NODE,
  LINE_EDGE,
  LINE_KINDS,
  POINT_NODE,
  SHAPE_NODE,
  VALIGNS,
  type Dash,
  type EndKind,
  type LineKind,
} from './constants';

export const isShape = (node: DiagramNode): boolean => node.type === SHAPE_NODE;
export const isIcon = (node: DiagramNode): boolean => node.type === ICON_NODE;
export const isPoint = (node: DiagramNode): boolean => node.type === POINT_NODE;
export const isLine = (edge: DiagramEdge): boolean => edge.type === LINE_EDGE;
/** Elementer brugeren ser og markerer; frie linjeender er kun med i dokumentet. */
export const isVisible = (node: DiagramNode): boolean => !isPoint(node);

export const isShapeId = (value: unknown): value is ShapeId =>
  typeof value === 'string' && (SHAPE_IDS as readonly string[]).includes(value);

export const shapeOf = (node: DiagramNode): ShapeId =>
  isShapeId(node.data.shape) ? node.data.shape : DEFAULT_SHAPE;

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
  typeof value === 'string' && (list as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

export const lineKindOf = (edge: DiagramEdge): LineKind =>
  oneOf(LINE_KINDS, edge.data.kind, 'straight');
export const dashOf = (item: { readonly data: JsonObject }): Dash =>
  oneOf(DASHES, item.data.dash, 'solid');
export const endOf = (edge: DiagramEdge, end: 'source' | 'target'): EndKind =>
  oneOf(END_KINDS, edge.data[`${end}End`], end === 'target' ? 'arrow' : 'none');
export const alignOf = (node: DiagramNode) => oneOf(ALIGNS, node.data.align, 'center');
export const valignOf = (node: DiagramNode) => oneOf(VALIGNS, node.data.valign, 'middle');

export const iconOf = (node: DiagramNode): string | null =>
  typeof node.data.icon === 'string' && node.data.icon ? node.data.icon : null;

export const labelOf = (edge: DiagramEdge): string =>
  typeof edge.data.label === 'string' ? edge.data.label : '';

/** Et tal i et interval; ukendte værdier giver standarden. */
export function numberIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export const strokeWidthOf = (item: { readonly data: JsonObject }): number =>
  numberIn(item.data.strokeWidth, 0.5, 12, 1.4);
export const opacityOf = (item: { readonly data: JsonObject }): number =>
  numberIn(item.data.opacity, 0, 1, 1);
export const fontSizeOf = (item: { readonly data: JsonObject }): number =>
  numberIn(item.data.fontSize, 8, 96, 14);

/** En farve er et palet-id eller en hex-farve (`#rgb` eller `#rrggbb`); alt andet er ingen farve. */
export function paintOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (colorOf(value)) return value;
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value) ? value.toLowerCase() : null;
}

export const groupOf = (node: DiagramNode): string | null =>
  typeof node.data.group === 'string' && node.data.group ? node.data.group : null;

export const isLocked = (node: DiagramNode): boolean => node.data.locked === true;

export const nodeById = (doc: DiagramDocument, id: string): DiagramNode | undefined =>
  doc.nodes.find((n) => n.id === id);

/** Elementets position (øverste venstre hjørne) i dokumentet, hvis det findes. */
export function nodePositionOf(doc: DiagramDocument, id: string) {
  const node = nodeById(doc, id);
  return node && typeof node.data.x === 'number' && typeof node.data.y === 'number'
    ? { x: node.data.x, y: node.data.y }
    : undefined;
}
