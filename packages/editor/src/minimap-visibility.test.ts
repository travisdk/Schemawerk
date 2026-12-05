// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  minimapShown,
  nextMinimapMode,
  wholeDiagramVisible,
  type MinimapView,
} from './minimap-visibility';

const bounds = { x: 0, y: 0, width: 400, height: 300 };
const view = (zoom: number, x = 0, y = 0): MinimapView => ({
  transform: [x, y, zoom],
  width: 800,
  height: 600,
});

describe('wholeDiagramVisible', () => {
  it('er sand når hele diagrammet ligger inden for udsnittet', () => {
    expect(wholeDiagramVisible(bounds, view(1, 50, 50))).toBe(true);
    expect(wholeDiagramVisible(bounds, view(2.5))).toBe(false);
  });

  it('er falsk når en kant ligger uden for udsnittet', () => {
    expect(wholeDiagramVisible(bounds, view(1, -1, 0))).toBe(false);
    expect(wholeDiagramVisible(bounds, view(1, 0, 301))).toBe(false);
    expect(wholeDiagramVisible(bounds, view(1, 0, 300))).toBe(true);
  });

  it('tæller zoom med: samme diagram kan være synligt ved lavere zoom', () => {
    expect(wholeDiagramVisible(bounds, view(0.5))).toBe(true);
    expect(wholeDiagramVisible(bounds, view(2))).toBe(true);
    expect(wholeDiagramVisible(bounds, view(2.1))).toBe(false);
  });
});

describe('minimapShown', () => {
  it('altid til og altid fra uanset udsnittet', () => {
    expect(minimapShown('always', bounds, view(0.5))).toBe(true);
    expect(minimapShown('never', bounds, view(4))).toBe(false);
  });

  it('automatisk: vises når diagrammet ikke er helt synligt, og skjules når det er', () => {
    expect(minimapShown('auto', bounds, view(0.5))).toBe(false);
    expect(minimapShown('auto', bounds, view(3))).toBe(true);
  });

  it('automatisk uden diagram (intet layout endnu) vises ikke', () => {
    expect(minimapShown('auto', null, view(3))).toBe(false);
  });
});

describe('nextMinimapMode', () => {
  it('skjuler et synligt minikort og viser et skjult', () => {
    expect(nextMinimapMode(true)).toBe('never');
    expect(nextMinimapMode(false)).toBe('always');
  });
});

