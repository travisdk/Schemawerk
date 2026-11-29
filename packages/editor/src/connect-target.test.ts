// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { NodeLayout } from '@diagrammix/core';
import { distanceToRect, findConnectTarget } from './connect-target';

const box = (id: string, x: number, y: number, width: number, height: number, extra = {}) =>
  ({ id, x, y, width, height, data: {}, ...extra }) as NodeLayout;

const kunde = box('kunde', 0, 0, 100, 60);
const ordre = box('ordre', 300, 0, 100, 60);
const all = () => true;

describe('findConnectTarget', () => {
  it('afstand til et rektangel er 0 indeni og målt til nærmeste kant udenfor', () => {
    expect(distanceToRect({ x: 50, y: 30 }, kunde)).toBe(0);
    expect(distanceToRect({ x: 130, y: 30 }, kunde)).toBe(30);
    expect(distanceToRect({ x: 103, y: 64 }, kunde)).toBe(5);
  });

  it('fanger en node inden for margenen og vælger det nærmeste forbindelsespunkt', () => {
    // Lidt til venstre for Ordre, ud for midten: venstre punkt.
    expect(findConnectTarget([kunde, ordre], { x: 270, y: 35 }, 40, all)).toEqual({
      nodeId: 'ordre',
      side: 'left',
      point: { x: 300, y: 30 },
    });
    // Over Ordre: øverste punkt.
    expect(findConnectTarget([kunde, ordre], { x: 345, y: -20 }, 40, all)?.side).toBe('top');
    // Inde i noden nær bunden: nederste punkt.
    expect(findConnectTarget([kunde, ordre], { x: 350, y: 55 }, 40, all)?.side).toBe('bottom');
  });

  it('intet mål uden for margenen', () => {
    expect(findConnectTarget([kunde, ordre], { x: 200, y: 30 }, 40, all)).toBeNull();
  });

  it('vælger den nærmeste node, og ved indlejring den inderste', () => {
    expect(findConnectTarget([kunde, ordre], { x: 120, y: 30 }, 400, all)?.nodeId).toBe('kunde');
    const frame = box('ramme', -50, -50, 600, 300);
    const usecase = box('uc', 100, 100, 80, 40);
    expect(findConnectTarget([frame, usecase], { x: 140, y: 120 }, 40, all)?.nodeId).toBe('uc');
  });

  it('springer noder over der ikke kan forbindes eller som typen afviser', () => {
    const lane = box('bane', 0, 0, 500, 500, { connectable: false });
    expect(findConnectTarget([lane], { x: 10, y: 10 }, 40, all)).toBeNull();
    expect(
      findConnectTarget([kunde, ordre], { x: 290, y: 30 }, 400, (id) => id !== 'ordre')?.nodeId,
    ).toBe('kunde');
  });
});
