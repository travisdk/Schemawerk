// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { minimapFrame, visibleRect } from './minimap-frame';

describe('visibleRect', () => {
  it('regner skærmudsnittet om til diagramkoordinater', () => {
    expect(visibleRect([100, -50, 2], 800, 600)).toEqual({
      x: -50,
      y: 25,
      width: 400,
      height: 300,
    });
  });
});

describe('minimapFrame', () => {
  const view = { x: 0, y: 0, width: 400, height: 300 };

  it('omslutter diagram og udsnit, centreret med margen', () => {
    const { box, scale } = minimapFrame({ x: 400, y: 0, width: 400, height: 300 }, view);
    expect(scale).toBe(4);
    expect(box).toEqual({ x: -20, y: -170, width: 840, height: 640 });
  });

  it('uden diagram bruges udsnittet alene', () => {
    expect(minimapFrame(null, view).scale).toBe(2);
  });
});
