// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EdgeLayout, NodeLayout, Rect } from './diagram-type';

/**
 * Forenklet tegning af et diagram til oversigten (minikortet). Alt er SVG-stier i
 * diagramkoordinater, så editoren kan tegne det uden at kende diagramtypen.
 */

/** En farve til lyst og mørkt tema; udeladt bruger oversigten temaets egen. */
export interface OverviewTone {
  readonly light: string;
  readonly dark: string;
}

export interface OverviewMark {
  readonly path: string;
  /** `fill`: udfyldt figur foran forbindelserne. `frame`: omrids bagved. `line`: streg bagved. */
  readonly paint: 'fill' | 'frame' | 'line';
  readonly tone?: OverviewTone;
}

export interface OverviewEdge {
  readonly path: string;
  readonly tone?: OverviewTone;
  /** Stregtykkelse i skærmpixels (standard 1). */
  readonly weight?: number;
  readonly dashed?: boolean;
}

/** Diagramtypens bidrag til oversigten; udeladt giver kasser og lige linjer. */
export interface DiagramOverview {
  node?(node: NodeLayout): readonly OverviewMark[];
  edge?(edge: EdgeLayout): OverviewEdge | null;
}

const n = (value: number) => Math.round(value * 100) / 100;

export function rectPath({ x, y, width, height }: Rect): string {
  return `M${n(x)} ${n(y)}h${n(width)}v${n(height)}h${n(-width)}z`;
}

export function ellipsePath({ x, y, width, height }: Rect): string {
  const rx = n(width / 2);
  const ry = n(height / 2);
  const middle = n(y + height / 2);
  return `M${n(x)} ${middle}a${rx} ${ry} 0 1 0 ${n(width)} 0a${rx} ${ry} 0 1 0 ${n(-width)} 0z`;
}

export function diamondPath({ x, y, width, height }: Rect): string {
  const cx = n(x + width / 2);
  const cy = n(y + height / 2);
  return `M${cx} ${n(y)}L${n(x + width)} ${cy}L${cx} ${n(y + height)}L${n(x)} ${cy}z`;
}

export function linePath(x1: number, y1: number, x2: number, y2: number): string {
  return `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`;
}

/** Standard for en node: en udfyldt kasse, eller et omrids for rammer man kan klikke igennem. */
export function defaultNodeMarks(node: NodeLayout): readonly OverviewMark[] {
  return [{ path: rectPath(node), paint: node.passThrough ? 'frame' : 'fill' }];
}

/** Standard for en forbindelse: en lige linje mellem endepunkterne. */
export function defaultEdge({ sourcePoint: s, targetPoint: t }: EdgeLayout): OverviewEdge {
  return { path: linePath(s.x, s.y, t.x, t.y) };
}
