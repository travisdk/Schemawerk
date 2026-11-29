// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { estimateTextWidth, type Point, type Rect } from '@diagrammix/core';
import { add, center, direction, distance, normal, round2 } from './geometry';

/** Hvordan en relations ende tegnes. */
export type EndStyle =
  'none' | 'arrow' | 'filled-arrow' | 'triangle' | 'diamond' | 'filled-diamond';

/** Hvilke tekster en relation kan bære. */
export type LabelMode = 'none' | 'name' | 'all';

export interface RelationStyle {
  readonly line: 'solid' | 'dashed';
  readonly sourceEnd: EndStyle;
  readonly targetEnd: EndStyle;
  /** Hvilke tekster brugeren kan redigere. */
  readonly labels: LabelMode;
  /** Ledetekst for navnefeltet i redigeringsformularen (standard "Navn"). */
  readonly labelCaption?: string;
}

export interface RelationLabels {
  readonly label: string;
  readonly sourceLabel: string;
  readonly targetLabel: string;
}

export interface EndShape {
  /** SVG-sti for pilespids/rombe ("" for ingen). */
  readonly path: string;
  readonly fill: 'none' | 'background' | 'stroke';
}

/** Alt der skal til for at tegne en relation; bruges både af React og af SVG-eksport. */
export interface RelationGeometry extends RelationStyle, RelationLabels {
  /** Linjen (afkortet så den ikke stikker ind i trekanter og romber). */
  readonly linePath: string;
  readonly sourcePoint: Point;
  readonly targetPoint: Point;
  readonly sourceShape: EndShape;
  readonly targetShape: EndShape;
  readonly labelPoint: Point;
  readonly sourceLabelPoint: Point;
  readonly targetLabelPoint: Point;
}

const ARROW = { length: 13, half: 6.5 };
const TRIANGLE = { length: 15, half: 8 };
const DIAMOND = { length: 22, half: 7 };

function pathOf(points: readonly Point[], close: boolean): string {
  const [first, ...rest] = points;
  if (!first) return '';
  const body = rest.map((p) => `L ${round2(p.x)} ${round2(p.y)}`).join(' ');
  return `M ${round2(first.x)} ${round2(first.y)} ${body}${close ? ' Z' : ''}`;
}

/**
 * Tegner en ende ved spidsen `tip`, hvor `dir` peger fra linjen ind mod spidsen.
 * Returnerer formen og hvor selve linjen skal stoppe.
 */
export function endShape(
  style: EndStyle,
  tip: Point,
  dir: Point,
): { shape: EndShape; lineEnd: Point } {
  const n = normal(dir);
  switch (style) {
    case 'arrow': {
      const base = add(tip, dir, -ARROW.length);
      return {
        shape: {
          path: pathOf([add(base, n, ARROW.half), tip, add(base, n, -ARROW.half)], false),
          fill: 'none',
        },
        lineEnd: tip,
      };
    }
    case 'filled-arrow': {
      const base = add(tip, dir, -ARROW.length);
      return {
        shape: {
          path: pathOf(
            [tip, add(base, n, ARROW.half * 0.85), add(base, n, -ARROW.half * 0.85)],
            true,
          ),
          fill: 'stroke',
        },
        lineEnd: base,
      };
    }
    case 'triangle': {
      const base = add(tip, dir, -TRIANGLE.length);
      return {
        shape: {
          path: pathOf([tip, add(base, n, TRIANGLE.half), add(base, n, -TRIANGLE.half)], true),
          fill: 'background',
        },
        lineEnd: base,
      };
    }
    case 'diamond':
    case 'filled-diamond': {
      const mid = add(tip, dir, -DIAMOND.length / 2);
      const back = add(tip, dir, -DIAMOND.length);
      return {
        shape: {
          path: pathOf([tip, add(mid, n, DIAMOND.half), back, add(mid, n, -DIAMOND.half)], true),
          fill: style === 'diamond' ? 'background' : 'stroke',
        },
        lineEnd: back,
      };
    }
    default:
      return { shape: { path: '', fill: 'none' }, lineEnd: tip };
  }
}

/** En nodes omrids; kanter klippes til den faktiske form. */
export interface Outline extends Rect {
  readonly shape?: 'rect' | 'ellipse' | 'diamond';
}

function inside(o: Outline, p: Point): boolean {
  const cx = o.x + o.width / 2;
  const cy = o.y + o.height / 2;
  const nx = (p.x - cx) / (o.width / 2 || 1);
  const ny = (p.y - cy) / (o.height / 2 || 1);
  switch (o.shape) {
    case 'ellipse':
      return nx * nx + ny * ny <= 1;
    case 'diamond':
      return Math.abs(nx) + Math.abs(ny) <= 1;
    default:
      return Math.abs(nx) <= 1 && Math.abs(ny) <= 1;
  }
}

/**
 * Hvor en stråle fra et punkt inde i omridset mod `toward` forlader det.
 * Rektangler regnes eksakt; ellipser og romber ved halvering.
 */
export function exitPoint(o: Outline, from: Point, toward: Point): Point {
  const dir = direction(from, toward);
  if (!o.shape || o.shape === 'rect') {
    const tx =
      dir.x > 0 ? (o.x + o.width - from.x) / dir.x : dir.x < 0 ? (o.x - from.x) / dir.x : Infinity;
    const ty =
      dir.y > 0 ? (o.y + o.height - from.y) / dir.y : dir.y < 0 ? (o.y - from.y) / dir.y : Infinity;
    const t = Math.max(0, Math.min(tx, ty));
    return add(from, dir, t);
  }
  let lo = 0;
  let hi = o.width + o.height;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (inside(o, add(from, dir, mid))) lo = mid;
    else hi = mid;
  }
  return add(from, dir, lo);
}

export interface RouteOptions {
  /** Sideværts forskydning (px), så parallelle relationer ikke ligger oven i hinanden. */
  readonly offset?: number;
}

/** Omtrentlig halv udstrækning af en tekst set fra en given retning. */
function halfExtent(text: string, size: number, side: Point): number {
  if (!text) return 0;
  const width = estimateTextWidth(text, { size, weight: 400 });
  const height = size + 4;
  return Math.abs(side.x) * (width / 2) + Math.abs(side.y) * (height / 2);
}

/** Et punkt ved siden af linjen, så teksten ikke overlapper den uanset linjens hældning. */
/** Pladsholder for tomme multipliciteter (bestemmer kun placeringen). */
const EMPTY_SLOT = '0..*';

function besideLine(anchor: Point, side: Point, text: string, size: number): Point {
  return add(anchor, side, 6 + halfExtent(text, size, side));
}

function finish(
  style: RelationStyle,
  labels: RelationLabels,
  sourcePoint: Point,
  targetPoint: Point,
  linePath: (s: Point, t: Point) => string,
  sourceDir: Point,
  targetDir: Point,
  label: { readonly point: Point } | { readonly side: Point },
): RelationGeometry {
  const s = endShape(style.sourceEnd, sourcePoint, sourceDir);
  const t = endShape(style.targetEnd, targetPoint, targetDir);
  const forward = direction(sourcePoint, targetPoint);
  const backward = { x: -forward.x, y: -forward.y };
  const n = normal(forward);
  // Tekster lægges på linjens øvre side, så de ikke skifter side når linjen drejes lidt.
  const side = 'side' in label ? label.side : n.y <= 0 ? n : { x: -n.x, y: -n.y };
  const along = Math.min(26, distance(sourcePoint, targetPoint) / 3);
  const mid = { x: (sourcePoint.x + targetPoint.x) / 2, y: (sourcePoint.y + targetPoint.y) / 2 };
  return {
    ...style,
    ...labels,
    linePath: linePath(s.lineEnd, t.lineEnd),
    sourcePoint,
    targetPoint,
    sourceShape: s.shape,
    targetShape: t.shape,
    labelPoint: 'point' in label ? label.point : besideLine(mid, side, labels.label, 12),
    // Tomme multipliciteter placeres som en kort tekst, så en "+"-plads i editoren står ved siden af linjen.
    sourceLabelPoint: besideLine(
      add(sourcePoint, forward, along),
      side,
      labels.sourceLabel || EMPTY_SLOT,
      11,
    ),
    targetLabelPoint: besideLine(
      add(targetPoint, backward, along),
      side,
      labels.targetLabel || EMPTY_SLOT,
      11,
    ),
  };
}

/**
 * Beregner en lige relation mellem to omrids: endepunkter på kanten, ender,
 * og placering af navn og multipliciteter.
 */
export function routeRelation(
  source: Outline,
  target: Outline,
  style: RelationStyle,
  labels: RelationLabels,
  options: RouteOptions = {},
): RelationGeometry {
  const offset = options.offset ?? 0;
  const sc = center(source);
  const tc = center(target);
  const shift = normal(direction(sc, tc));
  const s0 = add(sc, shift, offset);
  const t0 = add(tc, shift, offset);
  const sourcePoint = exitPoint(source, inside(source, s0) ? s0 : sc, t0);
  const targetPoint = exitPoint(target, inside(target, t0) ? t0 : tc, s0);
  const forward = direction(sourcePoint, targetPoint);
  const n = normal(forward);
  // Parallelle relationer får teksten på hver deres yderside; ellers den øvre side.
  const side =
    offset !== 0
      ? { x: shift.x * Math.sign(offset), y: shift.y * Math.sign(offset) }
      : n.y <= 0
        ? n
        : { x: -n.x, y: -n.y };
  return finish(
    style,
    labels,
    sourcePoint,
    targetPoint,
    (a, b) => pathOf([a, b], false),
    { x: -forward.x, y: -forward.y },
    forward,
    { side },
  );
}

/** En relation fra en node til sig selv: en løkke over øverste højre hjørne. */
export function routeSelfLoop(
  node: Outline,
  style: RelationStyle,
  labels: RelationLabels,
  index = 0,
): RelationGeometry {
  const size = 42 + index * 18;
  const start = exitPoint(node, center(node), { x: node.x + node.width * 0.7, y: node.y - 1000 });
  const end = exitPoint(node, center(node), {
    x: node.x + node.width + 1000,
    y: node.y + node.height * 0.3,
  });
  const c1 = { x: start.x, y: start.y - size };
  const c2 = { x: end.x + size, y: end.y };
  return finish(
    style,
    labels,
    start,
    end,
    (a, b) =>
      `M ${round2(a.x)} ${round2(a.y)} C ${round2(c1.x)} ${round2(c1.y)} ${round2(c2.x)} ${round2(c2.y)} ${round2(b.x)} ${round2(b.y)}`,
    direction(c1, start),
    direction(c2, end),
    { point: { x: end.x + size * 0.55, y: start.y - size * 0.75 } },
  );
}

export interface RoutableEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
}

/**
 * Forskydninger for relationer mellem samme par noder, så de lægges side om
 * side. Løkker (kilde = mål) får et løbenummer i stedet.
 */
export function parallelOffsets(edges: readonly RoutableEdge[], spacing = 16): Map<string, number> {
  const groups = new Map<string, RoutableEdge[]>();
  for (const e of edges) {
    const key =
      e.source < e.target ? `${e.source}\u0000${e.target}` : `${e.target}\u0000${e.source}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const result = new Map<string, number>();
  for (const group of groups.values()) {
    group.forEach((e, i) => {
      if (e.source === e.target) {
        result.set(e.id, i);
        return;
      }
      const centered = (i - (group.length - 1) / 2) * spacing;
      // Forskydningen regnes i forhold til kantens egen retning; vend fortegnet for den omvendte retning.
      result.set(e.id, e.source < e.target ? centered : -centered);
    });
  }
  return result;
}
