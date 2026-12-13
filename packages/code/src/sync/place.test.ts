// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramEdge, DiagramNode } from '@schemawerk/core';
import { placeNew } from './place';

const node = (id: string, x = 0, y = 0): DiagramNode => ({
  id,
  type: 'uml.class',
  text: id,
  data: { x, y },
});
const edge = (source: string, target: string): DiagramEdge => ({
  id: `${source}-${target}`,
  type: 'uml.association',
  source,
  target,
  data: {},
});
const measure = () => ({ width: 100, height: 60 });

/** Går linjen mellem midterne af a og b gennem boksen c? (prøver punkter langs linjen) */
function through(a: DiagramNode, b: DiagramNode, c: DiagramNode): boolean {
  const mid = (n: DiagramNode) => ({ x: (n.data.x as number) + 50, y: (n.data.y as number) + 30 });
  const [p, q] = [mid(a), mid(b)];
  for (let t = 0; t <= 1; t += 0.01) {
    const x = p.x + (q.x - p.x) * t;
    const y = p.y + (q.y - p.y) * t;
    const [cx, cy] = [c.data.x as number, c.data.y as number];
    if (x > cx && x < cx + 100 && y > cy && y < cy + 60) return true;
  }
  return false;
}

describe('placeNew', () => {
  it('lægger en ny node, så dens egne linjer ikke går gennem andre noder', () => {
    const placed = [node('A'), node('X', 0, 240), node('Z', 0, 480)];
    const [added] = placeNew(placed, [node('N')], [edge('N', 'A'), edge('N', 'Z')], measure);
    if (!added) throw new Error('ingen node');
    const [a, x, z] = placed as [DiagramNode, DiagramNode, DiagramNode];
    expect(through(added, a, x)).toBe(false);
    expect(through(added, z, x)).toBe(false);
  });

  it('flytter ikke de eksisterende noder', () => {
    const placed = [node('A', 40, 80)];
    const [added] = placeNew(placed, [node('N')], [edge('N', 'A')], measure);
    expect(placed[0]?.data).toEqual({ x: 40, y: 80 });
    expect(added?.data).toEqual({ x: 40, y: 200 });
  });
});
