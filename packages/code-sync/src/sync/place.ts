// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge, DiagramNode } from '@schemawerk/core';
import { findFreeSpot, nodePosition } from '@schemawerk/diagram-common';

const GAP = 60;
/** Hvor mange pladser ud i hver retning der prøves omkring en nabo. */
const RINGS = 3;

type Measure = (node: DiagramNode) => { readonly width: number; readonly height: number };

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

type Line = readonly [Box, Box];

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + GAP / 4 &&
  b.x < a.x + a.width + GAP / 4 &&
  a.y < b.y + b.height + GAP / 4 &&
  b.y < a.y + a.height + GAP / 4;

/** Går linjen mellem de to midtpunkter gennem boksen? */
function crosses([from, to]: Line, box: Box): boolean {
  const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    if (x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height) return true;
  }
  return false;
}

/** Pladserne omkring en nabo, de nærmeste først: under, til højre, til venstre og over. */
function around(neighbor: Box, size: { width: number; height: number }) {
  const down = neighbor.height + GAP;
  const right = neighbor.width + GAP;
  const left = -(size.width + GAP);
  const up = -(size.height + GAP);
  const spots: { x: number; y: number }[] = [];
  for (let ring = 0; ring < RINGS; ring++) {
    const far = ring * (size.width + GAP);
    spots.push(
      { x: neighbor.x + far, y: neighbor.y + down },
      { x: neighbor.x - far, y: neighbor.y + down },
      { x: neighbor.x + right + far, y: neighbor.y },
      { x: neighbor.x + left - far, y: neighbor.y },
      { x: neighbor.x + far, y: neighbor.y + up },
      { x: neighbor.x + right + far, y: neighbor.y + down },
      { x: neighbor.x + left - far, y: neighbor.y + down },
    );
  }
  return spots;
}

function spotFor(
  boxes: readonly Box[],
  lines: readonly Line[],
  neighbors: readonly Box[],
  size: { width: number; height: number },
) {
  const neighbor = neighbors[0];
  if (neighbor) {
    // Hverken den nye node eller dens egne linjer til naboerne må dække noget.
    const own = (box: Box) => neighbors.map((n): Line => [box, n]);
    const clear = around(neighbor, size).find((at) => {
      const box = { ...at, ...size };
      return (
        !boxes.some((b) => overlaps(b, box)) &&
        !lines.some((l) => crosses(l, box)) &&
        !own(box).some((l) => boxes.some((b) => !neighbors.includes(b) && crosses(l, b)))
      );
    });
    if (clear) return clear;
  }
  const start = neighbor
    ? { x: neighbor.x, y: neighbor.y + neighbor.height + GAP }
    : {
        x: boxes.length ? Math.max(...boxes.map((b) => b.x + b.width)) + GAP : 0,
        y: boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0,
      };
  return findFreeSpot(boxes, start, size);
}

/**
 * Placerer nye noder ved en de har relation til, ellers til højre for alt, uden at dække noder
 * eller de linjer der allerede er der, og uden at dens egne linjer går gennem andre noder.
 * Resten flyttes ikke.
 */
export function placeNew(
  placed: readonly DiagramNode[],
  added: readonly DiagramNode[],
  edges: readonly DiagramEdge[],
  measure: Measure,
): DiagramNode[] {
  const boxes = new Map<string, Box>(
    placed.map((n) => [n.id, { ...nodePosition(n), ...measure(n) }]),
  );
  return added.map((node) => {
    const size = measure(node);
    const neighbors = edges
      .filter((e) => e.source === node.id || e.target === node.id)
      .flatMap((e) => boxes.get(e.source === node.id ? e.target : e.source) ?? []);
    const lines = edges.flatMap((e): Line[] => {
      const [from, to] = [boxes.get(e.source), boxes.get(e.target)];
      return from && to ? [[from, to]] : [];
    });
    const at = spotFor([...boxes.values()], lines, neighbors, size);
    boxes.set(node.id, { x: at.x, y: at.y, width: size.width, height: size.height });
    return { ...node, data: { ...node.data, x: at.x, y: at.y } };
  });
}
