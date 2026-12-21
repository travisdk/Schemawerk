// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Placerer relationernes tekster (navn, multipliciteter, roller), så de ikke dækker elementer,
 * linjer, pilehoveder eller hinanden. Alle relationer behandles samlet.
 */
import {
  estimateTextWidth,
  type EdgeLayout,
  type LayoutResult,
  type NodeLayout,
  type Point,
  type Rect,
  type TextMeasurer,
} from '@schemawerk/core';
import { add, direction, distance, unionRects } from './geometry';
import { LabelObstacles } from './label-grid';
import { besideAt, lengthOf } from './label-line';
import { placeLoopName, placeName, type NameHints } from './label-name';
import type { EndStyle } from './end-shapes';
import type { RelationGeometry } from './relations';

type Field = 'label' | 'source' | 'target';

const END_LENGTH: Record<EndStyle, number> = {
  none: 0,
  arrow: 13,
  'filled-arrow': 13,
  triangle: 15,
  diamond: 22,
  'filled-diamond': 22,
  circle: 10,
  one: 16,
  'zero-or-one': 22,
  'one-or-more': 22,
  'zero-or-more': 28,
};
const END_HALF = 9;
const GAPS = [5, 10, 18, 28, 42, 60, 84, 116];
const ALONG = [14, 22, 30, 40, 52, 66, 82, 100, 124, 152];
const NAME_GAP = 5;
const AIR = 3;

/** Tekstens boks om dens midtpunkt. Bredden har luft til glorien og til skrifter lidt bredere end skønnet. */
export function labelBox(
  text: string,
  at: Point,
  field: Field,
  measure: TextMeasurer = estimateTextWidth,
): Rect {
  const size = field === 'label' ? 12 : 11;
  const width = measure(text, { size, weight: 400 }) * 1.08 + 4;
  const height = size + 4;
  return { x: at.x - width / 2, y: at.y - height / 2, width, height };
}

/** Linjen som punkter; en løkkes kurve deles i korte stykker. */
export function linePoints(g: RelationGeometry): Point[] {
  const points: Point[] = [g.sourcePoint];
  for (const [, command = '', body = ''] of g.linePath.matchAll(/([MLC])([^MLC]*)/g)) {
    const v = body.trim().split(/\s+/).map(Number);
    const at = (i: number) => ({ x: v[i] ?? 0, y: v[i + 1] ?? 0 });
    if (command !== 'C') points.push(at(0));
    else {
      const from = points[points.length - 1] ?? g.sourcePoint;
      const [c1, c2, to] = [at(0), at(2), at(4)];
      for (let i = 1; i <= 16; i++) {
        const t = i / 16;
        const u = 1 - t;
        const mix = (k: 'x' | 'y') =>
          u ** 3 * from[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * to[k];
        points.push({ x: mix('x'), y: mix('y') });
      }
    }
  }
  points.push(g.targetPoint);
  return points.filter((p, i) => i === 0 || distance(p, points[i - 1] ?? p) > 0.5);
}

/** Flader omkring pilespidser, romber og crow's foot i begge ender. */
export function endBoxes(g: RelationGeometry): Rect[] {
  const points = linePoints(g);
  const box = (tip: Point, next: Point | undefined, style: EndStyle): Rect[] => {
    const length = END_LENGTH[style];
    if (!next || length === 0) return [];
    const back = add(tip, direction(tip, next), length);
    const n = direction(tip, next);
    const wide = { x: Math.abs(n.y) * END_HALF, y: Math.abs(n.x) * END_HALF };
    const x = Math.min(tip.x, back.x) - wide.x;
    const y = Math.min(tip.y, back.y) - wide.y;
    return [
      {
        x,
        y,
        width: Math.max(tip.x, back.x) + wide.x - x,
        height: Math.max(tip.y, back.y) + wide.y - y,
      },
    ];
  };
  return [
    ...box(g.sourcePoint, points[1], g.sourceEnd),
    ...box(g.targetPoint, points[points.length - 2], g.targetEnd),
  ];
}

/** Pladser til en endetekst: nær linjen før fjern, på oversiden før undersiden. */
function* candidates(points: readonly Point[], steps: readonly number[], size: Rect) {
  for (const gap of GAPS)
    for (const s of steps)
      for (const side of [1, -1] as const) yield besideAt(points, s, size, gap, side);
}

/** Den bedste plads blandt `steps`; den foreslåede plads gælder, hvis den er fri. */
function search(
  text: string,
  field: Field,
  preferred: Point,
  points: readonly Point[],
  steps: readonly number[],
  obstacles: LabelObstacles,
  measure: TextMeasurer,
): Point {
  const from = field === 'target' ? [...points].reverse() : points;
  const size = labelBox(text, preferred, field, measure);
  const line = lineBounds(points);
  let best = { point: preferred, cost: obstacles.penalty(size, line) };
  if (best.cost === 0) return best.point;
  for (const point of candidates(from, steps.length > 0 ? steps : [lengthOf(points) / 2], size)) {
    const cost = obstacles.penalty(labelBox(text, point, field, measure), line);
    if (cost === 0) return point;
    if (cost < best.cost) best = { point, cost };
  }
  return best.point;
}

/** Den første frie plads for en endetekst; findes ingen, den der dækker mindst. */
function chooseEnd(
  text: string,
  field: Field,
  preferred: Point,
  points: readonly Point[],
  obstacles: LabelObstacles,
  measure: TextMeasurer,
): Point {
  const total = lengthOf(points);
  const steps = ALONG.filter((s) => s < total * 0.8);
  return search(text, field, preferred, points, steps, obstacles, measure);
}

/** Navnet: efter brugerens valg, ellers efter reglen i `label-name.ts`. */
function chooseName(
  g: RelationGeometry & NameHints,
  obstacles: LabelObstacles,
  measure: TextMeasurer,
): Point {
  const points = linePoints(g);
  const size = labelBox(g.label, g.labelPoint, 'label', measure);
  if (g.labelAt !== undefined)
    return besideAt(points, g.labelAt * lengthOf(points), size, NAME_GAP);
  const line = lineBounds(points);
  const blocked = (at: Point) =>
    obstacles.penalty(withAir(labelBox(g.label, at, 'label', measure)), line);
  // En løkke (kurve): «over linjen» kan være inde i løkken. Navnet bliver på løkkens egen plads, hvis den
  // er fri, og rykkes ellers udad.
  const loop = g.linePath.includes('C');
  if (loop && blocked(g.labelPoint) === 0) return g.labelPoint;
  const outside = loop
    ? placeLoopName(g.sourcePoint, g.targetPoint, g.labelPoint, size, blocked)
    : null;
  if (outside) return outside;
  return placeName({
    points,
    rightAngled: isBent(g),
    nearSource: Boolean(g.labelNearSource),
    size,
    blocked,
  });
}

/** Skriftens linjehøjde på skærmen er lidt større end boksen; navnet holder så meget luft over og under. */
const withAir = (box: Rect): Rect => ({ ...box, y: box.y - AIR, height: box.height + 2 * AIR });

const lineBounds = (points: readonly Point[]) =>
  unionRects(points.map((q) => ({ ...q, width: 0, height: 0 })));

/**
 * En retvinklet linje: mindst ét knæk, og hvert stykke er vandret eller lodret (ingen kurve, og
 * ikke en skrå linje uden om elementer).
 */
function isBent(g: RelationGeometry): boolean {
  if (/C/.test(g.linePath)) return false;
  const points = linePoints(g);
  if (points.length < 3) return false;
  return points.every((p, i) => {
    const before = points[i - 1];
    return !before || Math.abs(p.x - before.x) < 0.5 || Math.abs(p.y - before.y) < 0.5;
  });
}

const KEYS = {
  label: ['label', 'labelPoint'],
  source: ['sourceLabel', 'sourceLabelPoint'],
  target: ['targetLabel', 'targetLabelPoint'],
} as const;

/** Teksterne med deres bokse, som de er placeret (til grænser og tests). */
export function labelBoxes(
  edges: Iterable<EdgeLayout>,
  measure: TextMeasurer = estimateTextWidth,
): { edge: string; field: Field; box: Rect }[] {
  return [...edges].flatMap((edge) => {
    const g = edge.data as unknown as RelationGeometry;
    return (['label', 'source', 'target'] as const).flatMap((field) => {
      const [text, point] = KEYS[field];
      return g[text]
        ? [{ edge: edge.id, field, box: labelBox(g[text], g[point], field, measure) }]
        : [];
    });
  });
}

function obstaclesFor(shapes: Iterable<Rect>, edges: readonly EdgeLayout[]): LabelObstacles {
  const obstacles = new LabelObstacles();
  for (const shape of shapes) obstacles.addRect(shape);
  for (const edge of edges) {
    const g = edge.data as unknown as RelationGeometry;
    const points = linePoints(g);
    points.slice(1).forEach((b, i) => obstacles.addSegment({ a: points[i] as Point, b }));
    for (const box of endBoxes(g)) obstacles.addMark(box);
  }
  return obstacles;
}

/**
 * Layoutet med teksterne placeret og med dem inden for grænserne. `shapes` er elementernes
 * omrids (uden rammer, som relationerne ligger inden i).
 */
export function layoutWithLabels(
  nodes: ReadonlyMap<string, NodeLayout>,
  routed: ReadonlyMap<string, EdgeLayout>,
  shapes: ReadonlyMap<string, Rect>,
  measure: TextMeasurer = estimateTextWidth,
): LayoutResult {
  const edges = [...routed.values()];
  const obstacles = obstaclesFor(shapes.values(), edges);
  const data = new Map(edges.map((e) => [e.id, { ...(e.data as unknown as RelationGeometry) }]));
  // Enderne først, så de navne brugeren har flyttet, og til sidst de automatiske, som viger for dem.
  const passes = [
    ['source', () => true],
    ['target', () => true],
    ['label', (g: NameHints) => g.labelAt !== undefined],
    ['label', (g: NameHints) => g.labelAt === undefined],
  ] as const;
  for (const [field, applies] of passes)
    for (const edge of edges) {
      const g = data.get(edge.id) as RelationGeometry & NameHints;
      const [text, key] = KEYS[field];
      if (!g[text] || !applies(g)) continue;
      const point =
        field === 'label'
          ? chooseName(g, obstacles, measure)
          : chooseEnd(g[text], field, g[key], linePoints(g), obstacles, measure);
      data.set(edge.id, { ...g, [key]: point });
      obstacles.addMark(labelBox(g[text], point, field, measure));
    }
  const placed = new Map(
    edges.map((e) => [e.id, { ...e, data: data.get(e.id) as unknown as Record<string, unknown> }]),
  );
  const boxes = labelBoxes(placed.values(), measure).map((l) => l.box);
  return { nodes, edges: placed, bounds: unionRects([...nodes.values(), ...boxes]) };
}
