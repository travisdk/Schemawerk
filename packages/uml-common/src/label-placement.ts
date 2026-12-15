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
  one: 16,
  'zero-or-one': 22,
  'one-or-more': 22,
  'zero-or-more': 28,
};
const END_HALF = 9;
const GAPS = [5, 10, 18, 28, 42, 60, 84, 116];
const ALONG = [14, 22, 30, 40, 52, 66, 82, 100, 124, 152];
const FRACTIONS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88];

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

/** Punktet `s` pixels henne ad linjen og linjens retning dér. */
function along(points: readonly Point[], s: number): { at: Point; dir: Point } {
  let left = s;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i] as Point;
    const b = points[i + 1] as Point;
    const length = distance(a, b);
    if (left <= length || i === points.length - 2)
      return { at: add(a, direction(a, b), Math.min(left, length)), dir: direction(a, b) };
    left -= length;
  }
  return { at: points[0] ?? { x: 0, y: 0 }, dir: { x: 1, y: 0 } };
}

const lengthOf = (points: readonly Point[]) =>
  points.reduce((sum, p, i) => sum + (i === 0 ? 0 : distance(points[i - 1] as Point, p)), 0);

/** Mulige pladser: nær linjen før fjern, på oversiden (til højre for lodrette) før undersiden. */
function* candidates(points: readonly Point[], steps: readonly number[], size: Rect) {
  for (const gap of GAPS)
    for (const s of steps) {
      const { at, dir } = along(points, s);
      let n = { x: -dir.y, y: dir.x };
      if (n.y > 0.01 || (Math.abs(n.y) <= 0.01 && n.x < 0)) n = { x: -n.x, y: -n.y };
      const reach = gap + (Math.abs(n.x) * size.width) / 2 + (Math.abs(n.y) * size.height) / 2;
      for (const side of [1, -1]) yield { point: add(at, n, side * reach), anchor: at };
    }
}

/** Den bedste plads blandt `steps`; `keepPreferred`: den foreslåede plads gælder, hvis den er fri. */
function search(
  text: string,
  field: Field,
  preferred: Point,
  points: readonly Point[],
  steps: readonly number[],
  obstacles: LabelObstacles,
  measure: TextMeasurer,
  keepPreferred: boolean,
): { point: Point; cost: number } {
  const total = lengthOf(points);
  const from = field === 'target' ? [...points].reverse() : points;
  const size = labelBox(text, preferred, field, measure);
  const anchor = along(from, steps[0] ?? total / 2).at;
  let best = {
    point: preferred,
    cost: keepPreferred ? obstacles.penalty(size, anchor) : Number.POSITIVE_INFINITY,
  };
  if (best.cost === 0) return best;
  for (const c of candidates(from, steps.length > 0 ? steps : [total / 2], size)) {
    const cost = obstacles.penalty(labelBox(text, c.point, field, measure), c.anchor);
    if (cost === 0) return { point: c.point, cost };
    if (cost < best.cost) best = { point: c.point, cost };
  }
  return best;
}

/**
 * Den første frie plads; findes ingen, den der dækker mindst. Et navn på en linje med knæk
 * prøves først på linjens første stykke, tæt ved udgangspunktet, og først dernæst midt på linjen.
 */
function choose(
  text: string,
  field: Field,
  preferred: Point,
  points: readonly Point[],
  obstacles: LabelObstacles,
  measure: TextMeasurer,
  bent: boolean,
): Point {
  const total = lengthOf(points);
  if (field === 'label' && bent && points.length > 1) {
    const first = distance(points[0] as Point, points[1] as Point);
    const near = ALONG.filter((s) => s < first - 4);
    if (near.length > 0) {
      const found = search(text, field, preferred, points, near, obstacles, measure, false);
      if (found.cost === 0) return found.point;
    }
  }
  const steps =
    field === 'label' ? FRACTIONS.map((f) => f * total) : ALONG.filter((s) => s < total * 0.8);
  return search(text, field, preferred, points, steps, obstacles, measure, true).point;
}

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
  // Enderne først: en multiplicitet hører til ét sted, navnet kan stå hvor som helst på linjen.
  for (const field of ['source', 'target', 'label'] as const)
    for (const edge of edges) {
      const g = data.get(edge.id) as RelationGeometry;
      const [text, key] = KEYS[field];
      if (!g[text]) continue;
      const point = choose(g[text], field, g[key], linePoints(g), obstacles, measure, isBent(g));
      data.set(edge.id, { ...g, [key]: point });
      obstacles.addMark(labelBox(g[text], point, field, measure));
    }
  const placed = new Map(
    edges.map((e) => [e.id, { ...e, data: data.get(e.id) as unknown as Record<string, unknown> }]),
  );
  const boxes = labelBoxes(placed.values(), measure).map((l) => l.box);
  return { nodes, edges: placed, bounds: unionRects([...nodes.values(), ...boxes]) };
}
