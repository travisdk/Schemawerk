// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Figurerne som geometri: en liste af SVG-stier i et felt på w×h med øverste venstre hjørne i (0,0). Den
 * samme geometri tegnes på lærredet, i SVG og i PNG/PDF, så de ser ens ud overalt.
 */
import type { Rect } from '@schemawerk/core';
import { BASIC_PARTS } from './parts-basic';
import { ISO_PARTS } from './parts-iso';
import type { ShapePart } from './parts';

export type { ShapePart } from './parts';

/** ISO 5807-figurerne (flowchart), basisfigurerne, og en tekstboks og en linje uden ramme. */
export const SHAPE_IDS = [
  'terminator',
  'process',
  'decision',
  'io',
  'predefined-process',
  'document',
  'multi-document',
  'manual-input',
  'manual-operation',
  'preparation',
  'data-store',
  'database',
  'connector',
  'off-page-connector',
  'delay',
  'annotation',
  'rectangle',
  'rounded-rectangle',
  'ellipse',
  'triangle',
  'star',
  'arrow',
  'text',
  'line',
] as const;

export type ShapeId = (typeof SHAPE_IDS)[number];

/** Tekstfeltets andel af figurens felt: tekst holder sig inden for figuren. */
const TEXT_SHARE: Readonly<Record<ShapeId, { readonly x: number; readonly y: number }>> = {
  terminator: { x: 0.86, y: 0.7 },
  process: { x: 1, y: 1 },
  decision: { x: 0.5, y: 0.5 },
  io: { x: 0.78, y: 1 },
  'predefined-process': { x: 0.84, y: 1 },
  document: { x: 1, y: 0.8 },
  'multi-document': { x: 0.9, y: 0.8 },
  'manual-input': { x: 0.8, y: 0.6 },
  'manual-operation': { x: 0.6, y: 1 },
  preparation: { x: 0.7, y: 1 },
  'data-store': { x: 0.8, y: 1 },
  database: { x: 1, y: 0.7 },
  connector: { x: 0.7, y: 0.7 },
  'off-page-connector': { x: 1, y: 0.65 },
  delay: { x: 0.75, y: 1 },
  annotation: { x: 1, y: 1 },
  rectangle: { x: 1, y: 1 },
  'rounded-rectangle': { x: 0.96, y: 0.96 },
  ellipse: { x: 0.7, y: 0.7 },
  triangle: { x: 0.5, y: 0.5 },
  star: { x: 0.6, y: 0.6 },
  arrow: { x: 0.7, y: 0.6 },
  text: { x: 1, y: 1 },
  line: { x: 1, y: 1 },
};

const PARTS: Readonly<Record<string, (w: number, h: number) => readonly ShapePart[]>> = {
  ...ISO_PARTS,
  ...BASIC_PARTS,
};

/** Figurens dele (stier) i et felt på w×h. */
export function shapeParts(id: ShapeId, w: number, h: number): readonly ShapePart[] {
  return PARTS[id]?.(w, h) ?? [];
}

/** Det område i feltet hvor tekst må stå, så den holder sig inden for figuren (rombe, parallelogram …). */
export function shapeTextArea(id: ShapeId, w: number, h: number): Rect {
  const share = TEXT_SHARE[id];
  const width = w * share.x;
  const height = h * share.y;
  return { x: (w - width) / 2, y: (h - height) / 2, width, height };
}

/** Tekstfeltets andel af feltet, som bruges når en figur skal være stor nok til sin tekst. */
export function textShare(id: ShapeId): { readonly x: number; readonly y: number } {
  return TEXT_SHARE[id];
}

/** Er figuren en ramme for tekst alene (ingen omrids, fx tekstboks og linje)? */
export const isBareShape = (id: ShapeId): boolean => id === 'text' || id === 'line';
