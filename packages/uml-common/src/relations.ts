// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { estimateTextWidth, type Point, type Rect } from '@schemawerk/core';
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
  /** Et punkt midt på selve linjen (fx til relationens værktøjslinje). */
  readonly midPoint: Point;
}

/** Linjeføring: lige linje eller vandrette/lodrette stykker med rette vinkler. */
export type Routing = 'straight' | 'orthogonal';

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
    midPoint: 'point' in label ? label.point : mid,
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

const FAR = 1e6;
/** Mindste overlap (px) før to noder forbindes med et enkelt lige stykke. */
const MIN_OVERLAP = 24;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Normalen til et vandret/lodret stykke: opad for vandrette, til højre for lodrette. */
/** Vender siden om, hvis den peger mod `away` (så teksten lægges på den anden side). */
function awaySide(side: Point, at: Point, away: Point | undefined): Point {
  if (!away) return side;
  const toward = (away.x - at.x) * side.x + (away.y - at.y) * side.y;
  return toward > 0 ? { x: -side.x, y: -side.y } : side;
}

function segmentSide(a: Point, b: Point): Point {
  return Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? { x: 0, y: -1 } : { x: 1, y: 0 };
}

export type Side = 'top' | 'right' | 'bottom' | 'left';

/** Hvordan en relation med rette vinkler lægges mellem to noder. */
export interface OrthoPlan {
  /** Lige stykke (vandret/lodret) eller Z-form med vandret/lodret ud- og indgang. */
  readonly mode: 'horizontal' | 'vertical' | 'z-horizontal' | 'z-vertical';
  readonly sourceSide: Side;
  readonly targetSide: Side;
}

export function orthoPlan(source: Rect, target: Rect): OrthoPlan {
  const sc = center(source);
  const tc = center(target);
  const xOverlap =
    Math.min(source.x + source.width, target.x + target.width) - Math.max(source.x, target.x);
  const yOverlap =
    Math.min(source.y + source.height, target.y + target.height) - Math.max(source.y, target.y);
  const right = tc.x > sc.x;
  const down = tc.y > sc.y;
  if (xOverlap >= MIN_OVERLAP && yOverlap < 0)
    return {
      mode: 'vertical',
      sourceSide: down ? 'bottom' : 'top',
      targetSide: down ? 'top' : 'bottom',
    };
  if (yOverlap >= MIN_OVERLAP && xOverlap < 0)
    return {
      mode: 'horizontal',
      sourceSide: right ? 'right' : 'left',
      targetSide: right ? 'left' : 'right',
    };
  if (Math.abs(tc.x - sc.x) >= Math.abs(tc.y - sc.y))
    return {
      mode: 'z-horizontal',
      sourceSide: right ? 'right' : 'left',
      targetSide: right ? 'left' : 'right',
    };
  return {
    mode: 'z-vertical',
    sourceSide: down ? 'bottom' : 'top',
    targetSide: down ? 'top' : 'bottom',
  };
}

export interface OrthoOptions extends RouteOptions {
  /**
   * Faste tilslutningspunkter langs siden (y for venstre/højre side, x for
   * top/bund), så flere relationer på samme side fordeles.
   */
  readonly sourcePort?: number;
  readonly targetPort?: number;
}

/**
 * Beregner en relation med rette vinkler: et lige stykke når noderne
 * overlapper vandret eller lodret, ellers en Z-form der forlader noden på den
 * side der vender mod målet. Navnet står ved det midterste stykke.
 */
export function routeOrthogonal(
  source: Outline,
  target: Outline,
  style: RelationStyle,
  labels: RelationLabels,
  options: OrthoOptions = {},
): RelationGeometry {
  const offset = options.offset ?? 0;
  const sc = center(source);
  const tc = center(target);
  const plan = orthoPlan(source, target);
  const x0 = Math.max(source.x, target.x);
  const x1 = Math.min(source.x + source.width, target.x + target.width);
  const y0 = Math.max(source.y, target.y);
  const y1 = Math.min(source.y + source.height, target.y + target.height);
  const right = tc.x > sc.x;
  const down = tc.y > sc.y;
  const along = (port: number | undefined, base: number, half: number) =>
    port ?? base + clamp(offset, -half + 6, half - 6);
  let points: Point[];
  if (plan.mode === 'vertical') {
    const x = clamp((x0 + x1) / 2 + offset, x0 + 6, x1 - 6);
    points = [
      exitPoint(source, { x, y: sc.y }, { x, y: down ? FAR : -FAR }),
      exitPoint(target, { x, y: tc.y }, { x, y: down ? -FAR : FAR }),
    ];
  } else if (plan.mode === 'horizontal') {
    const y = clamp((y0 + y1) / 2 + offset, y0 + 6, y1 - 6);
    points = [
      exitPoint(source, { x: sc.x, y }, { x: right ? FAR : -FAR, y }),
      exitPoint(target, { x: tc.x, y }, { x: right ? -FAR : FAR, y }),
    ];
  } else if (plan.mode === 'z-horizontal') {
    const sy = along(options.sourcePort, sc.y, source.height / 2);
    const ty = along(options.targetPort, tc.y, target.height / 2);
    const sp = exitPoint(source, { x: sc.x, y: sy }, { x: right ? FAR : -FAR, y: sy });
    const tp = exitPoint(target, { x: tc.x, y: ty }, { x: right ? -FAR : FAR, y: ty });
    const mx = (sp.x + tp.x) / 2 + offset;
    points = [sp, { x: mx, y: sp.y }, { x: mx, y: tp.y }, tp];
  } else {
    const sx = along(options.sourcePort, sc.x, source.width / 2);
    const tx = along(options.targetPort, tc.x, target.width / 2);
    const sp = exitPoint(source, { x: sx, y: sc.y }, { x: sx, y: down ? FAR : -FAR });
    const tp = exitPoint(target, { x: tx, y: tc.y }, { x: tx, y: down ? -FAR : FAR });
    const my = (sp.y + tp.y) / 2 + offset;
    points = [sp, { x: sp.x, y: my }, { x: tp.x, y: my }, tp];
  }
  // Fjern stykker af længde 0 (fx når Z-formen bliver en ret linje).
  points = points.filter((p, i) => i === 0 || distance(p, points[i - 1] ?? p) > 0.5);
  if (points.length < 2) return routeRelation(source, target, style, labels, options);
  return finishPath(style, labels, points);
}

/** Ender, sti og tekstplaceringer for en relation tegnet som en knækket linje. */
export function finishPath(
  style: RelationStyle,
  labels: RelationLabels,
  points: Point[],
  /** Læg navnet på den side af linjen, der vender væk fra dette punkt (fx en parallel linje). */
  awayFrom?: Point,
): RelationGeometry {
  const n = points.length;
  const first = points[0] as Point;
  const second = points[1] as Point;
  const last = points[n - 1] as Point;
  const beforeLast = points[n - 2] as Point;
  const s = endShape(style.sourceEnd, first, direction(second, first));
  const t = endShape(style.targetEnd, last, direction(beforeLast, last));
  // Navnet ved det længste stykke (ved lige lange: det midterste).
  let segment = Math.floor((n - 1) / 2);
  for (let i = 0; i < n - 1; i++) {
    const length = distance(points[i] as Point, points[i + 1] as Point);
    const best = distance(points[segment] as Point, points[segment + 1] as Point);
    if (length > best + 0.5) segment = i;
  }
  const a = points[segment] as Point;
  const b = points[segment + 1] as Point;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const startAlong = Math.min(26, distance(first, second) / 2);
  const endAlong = Math.min(26, distance(beforeLast, last) / 2);
  const inner = points.slice(1, -1);
  return {
    ...style,
    ...labels,
    linePath: pathOf([s.lineEnd, ...inner, t.lineEnd], false),
    sourcePoint: first,
    targetPoint: last,
    sourceShape: s.shape,
    targetShape: t.shape,
    labelPoint: besideLine(mid, awaySide(segmentSide(a, b), mid, awayFrom), labels.label, 12),
    midPoint: mid,
    sourceLabelPoint: besideLine(
      add(first, direction(first, second), startAlong),
      segmentSide(first, second),
      labels.sourceLabel || EMPTY_SLOT,
      11,
    ),
    targetLabelPoint: besideLine(
      add(last, direction(last, beforeLast), endAlong),
      segmentSide(beforeLast, last),
      labels.targetLabel || EMPTY_SLOT,
      11,
    ),
  };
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
