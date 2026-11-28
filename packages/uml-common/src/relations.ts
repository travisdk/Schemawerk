import type { Point, Rect } from '@diagrammix/core';
import { add, center, clipToRect, direction, distance, normal, round2 } from './geometry';

/** Hvordan en relations ende tegnes. */
export type EndStyle = 'none' | 'arrow' | 'triangle' | 'diamond' | 'filled-diamond';

/** Hvilke tekster en relation kan bære. */
export type LabelMode = 'none' | 'name' | 'all';

export interface RelationStyle {
  readonly line: 'solid' | 'dashed';
  readonly sourceEnd: EndStyle;
  readonly targetEnd: EndStyle;
  readonly labels: LabelMode;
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

/**
 * Beregner en lige relation mellem to rektangler: endepunkter på omridset,
 * ender, og placering af navn og multipliciteter.
 */
export function routeRelation(
  source: Rect,
  target: Rect,
  style: RelationStyle,
  labels: RelationLabels,
): RelationGeometry {
  const sourcePoint = clipToRect(source, center(target));
  const targetPoint = clipToRect(target, center(source));
  const forward = direction(sourcePoint, targetPoint);
  const backward = { x: -forward.x, y: -forward.y };
  const s = endShape(style.sourceEnd, sourcePoint, backward);
  const t = endShape(style.targetEnd, targetPoint, forward);
  const n = normal(forward);
  // Tekster lægges på linjens øvre side, så de ikke skifter side når linjen drejes lidt.
  const up = n.y <= 0 ? n : { x: -n.x, y: -n.y };
  const mid = {
    x: (sourcePoint.x + targetPoint.x) / 2,
    y: (sourcePoint.y + targetPoint.y) / 2,
  };
  const length = distance(sourcePoint, targetPoint);
  const along = Math.min(26, length / 3);
  return {
    ...style,
    ...labels,
    linePath: pathOf([s.lineEnd, t.lineEnd], false),
    sourcePoint,
    targetPoint,
    sourceShape: s.shape,
    targetShape: t.shape,
    labelPoint: add(mid, up, 12),
    sourceLabelPoint: add(add(sourcePoint, forward, along), up, 12),
    targetLabelPoint: add(add(targetPoint, backward, along), up, 12),
  };
}
