// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createRegistry, type DiagramDocument } from '@schemawerk/core';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import type { EditorRegistry } from '@schemawerk/editor';
import { clearRouteCache } from '@schemawerk/diagram-common';
import { createEditorStore } from '../../packages/editor/src/store';
import { arrangedClassDiagram } from './arranged';
import { measure } from './measure';
import { finalMove, previewMove } from './moves';
import { classDiagram, firstClasses, mindMap } from './synthetic';

/**
 * Regressionstests for ydelse (en del af pnpm verify). Grænserne er ca. tre
 * gange målene i docs/perf-2026-11.md (for arrangerede diagrammer det
 * foreslåede, realistiske mål), så de ikke fejler tilfældigt på en travl
 * maskine, men fanger det, hvis noget igen bliver kvadratisk eller kubisk.
 * De præcise tal måles med pnpm bench.
 */
const classType = createUmlClassType({});
const mindMapType = createMindMapType({});
const registry = createRegistry([classType, mindMapType]) as unknown as EditorRegistry;
const asDoc = (doc: unknown) => doc as DiagramDocument;
const QUICK = { runs: 3, warmup: 1 };

/** Median for et koldt layout (linjeføringens cache tømt før hver kørsel). */
const coldLayout = (doc: DiagramDocument) =>
  measure(
    () => classType.layout(doc),
    () => clearRouteCache(),
    QUICK,
  ).median;

describe('ydelse', () => {
  it('rette vinkler, gitter: 400 klasser < 900 ms og 1000 klasser < 3 s', () => {
    expect(coldLayout(asDoc(classDiagram(400, true)))).toBeLessThan(900);
    expect(coldLayout(asDoc(classDiagram(1000, true)))).toBeLessThan(3000);
  });

  it('rette vinkler, arrangeret (lange relationer): 400 klasser < 3 s', () => {
    expect(coldLayout(arrangedClassDiagram(classType, 400, true))).toBeLessThan(3000);
  });

  it('rette vinkler, gitter: flyt én af 400 klasser genbruger ruterne (< 300 ms)', () => {
    const store = createEditorStore({ registry, initialDocument: asDoc(classDiagram(400, true)) });
    let step = 0;
    const move = () => finalMove(store, ['c200'], step++ % 2 ? -20 : 20, 0);
    expect(measure(move, () => undefined, { runs: 5 }).median).toBeLessThan(300);
  });

  it('lige linjer og mind map vokser ikke kvadratisk', () => {
    const classes = asDoc(classDiagram(1000));
    const tree = asDoc(mindMap(2000));
    expect(
      measure(
        () => classType.layout(classes),
        () => classes,
      ).median,
    ).toBeLessThan(150);
    expect(
      measure(
        () => mindMapType.layout(tree),
        () => tree,
      ).median,
    ).toBeLessThan(150);
  });

  it('100 markerede: forhåndsvisning < 48 ms, endelig flytning < 150 ms, undo < 150 ms', () => {
    const doc = asDoc(classDiagram(400));
    const ids = firstClasses(100);
    const store = createEditorStore({ registry, initialDocument: doc });
    expect(
      measure(
        () => previewMove(store, ids, 40, 20),
        () => undefined,
      ).median,
    ).toBeLessThan(48);
    const fresh = () => createEditorStore({ registry, initialDocument: doc });
    expect(measure((s) => finalMove(s, ids, 40, 20), fresh).median).toBeLessThan(150);
    const moved = () => {
      const s = fresh();
      finalMove(s, ids, 40, 20);
      return s;
    };
    expect(measure((s) => s.getState().undo(), moved).median).toBeLessThan(150);
  });
});
