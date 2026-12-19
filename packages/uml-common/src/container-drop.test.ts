// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { containerAt, pushOutside } from './container-drop';

const box = { x: 100, y: 100, width: 200, height: 100 };

describe('pushOutside', () => {
  it('lader et frit element stå', () => {
    expect(pushOutside({ x: 0, y: 0, width: 50, height: 40 }, [box])).toEqual({ x: 0, y: 0 });
  });

  it('flytter et element, der ligger halvt i en beholder, helt ud over den nærmeste kant', () => {
    const p = pushOutside({ x: 60, y: 120, width: 80, height: 40 }, [box], 16);
    expect(p).toEqual({ x: 4, y: 120 });
  });

  it('havner ikke i nabobeholderen', () => {
    const next = { x: 300, y: 100, width: 200, height: 100 };
    const p = pushOutside({ x: 260, y: 110, width: 80, height: 40 }, [box, next], 16);
    const moved = { x: p.x, y: p.y, width: 80, height: 40 };
    for (const c of [box, next]) {
      const overlaps =
        moved.x < c.x + c.width &&
        c.x < moved.x + moved.width &&
        moved.y < c.y + c.height &&
        c.y < moved.y + moved.height;
      expect(overlaps).toBe(false);
    }
  });
});

describe('containerAt', () => {
  it('vælger beholderen med elementets midtpunkt, den mindste først', () => {
    const inner = { x: 120, y: 120, width: 60, height: 40 };
    const map = new Map([
      ['ydre', box],
      ['indre', inner],
    ]);
    expect(containerAt({ x: 130, y: 125, width: 20, height: 20 }, map)).toBe('indre');
    expect(containerAt({ x: 250, y: 150, width: 20, height: 20 }, map)).toBe('ydre');
    expect(containerAt({ x: 0, y: 0, width: 20, height: 20 }, map)).toBeNull();
    expect(containerAt({ x: 130, y: 125, width: 20, height: 20 }, map, 'indre')).toBe('ydre');
  });
});
