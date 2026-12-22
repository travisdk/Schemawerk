// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { afterAll, describe, it } from 'vitest';
import { createRegistry, type DiagramDocument } from '@schemawerk/core';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import { clearRouteCache } from '@schemawerk/diagram-common';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import type { EditorRegistry } from '@schemawerk/editor';
// Storen er intern i editoren (ikke offentligt API); målingerne bruger den direkte.
import { createEditorStore } from '../../packages/editor/src/store';
import { measure, toTable, writeResults, type Measurement } from './measure';
import { finalMove, previewMove } from './moves';
import { arrangedClassDiagram } from './arranged';
import { classDiagram, firstClasses, mindMap } from './synthetic';

/**
 * Ydelsesmålinger i Node (pnpm bench). Ikke en del af pnpm verify; de
 * generøse regressionsgrænser ligger i perf.test.ts.
 */
const classType = createUmlClassType({});
const mindMapType = createMindMapType({});
const registry = createRegistry([classType, mindMapType]) as unknown as EditorRegistry;
const results: Measurement[] = [];
const asDoc = (doc: unknown) => doc as DiagramDocument;

function record(group: string, name: string, value: { median: number; runs: number }) {
  results.push({ group, name, ...value });
}

/** Få kørsler for de langsomste målinger (1000 klasser med rette vinkler). */
const SLOW = { runs: 3, warmup: 0 };

/** Et koldt layout: linjeføringens cache tømmes før hver kørsel. */
const cold = (doc: DiagramDocument) => {
  clearRouteCache();
  return doc;
};

/** Selve placeringen (Arrangér), uden linjeføringen bagefter. */
function benchArrange(count: number) {
  const doc = asDoc(classDiagram(count, true));
  const sized = classType.layout(doc);
  const arrange = classType.actions?.find((a) => a.id === 'arrange');
  const slow = count >= 1000 ? SLOW : {};
  const run = () => arrange?.run({ doc, layout: sized, selection: null });
  record(
    'Layout',
    `Arrangér klassediagram ${count}`,
    measure(run, () => undefined, slow),
  );
}

describe('layout', () => {
  for (const count of [100, 400, 1000]) {
    const layout = (doc: DiagramDocument, options = {}) =>
      measure(
        () => classType.layout(doc),
        () => cold(doc),
        options,
      );
    it(`klassediagram ${count}`, () => {
      const straight = arrangedClassDiagram(classType, count);
      const orthogonal = arrangedClassDiagram(classType, count, true);
      const grid = asDoc(classDiagram(count, true));
      const slow = count >= 1000 ? SLOW : {};
      record('Layout', `Klassediagram ${count}, lige linjer`, layout(straight));
      record('Layout', `Klassediagram ${count}, rette vinkler`, layout(orthogonal, slow));
      record('Layout', `Klassediagram ${count}, rette vinkler, gitter`, layout(grid));
    });
    it(`arrangér klassediagram ${count}`, () => benchArrange(count));
    it(`klassediagram ${count}, ændring med rette vinkler`, () => {
      // Én klasse flyttes frem og tilbage; linjeføringen genbruger de upåvirkede ruter.
      const store = createEditorStore({
        registry,
        initialDocument: arrangedClassDiagram(classType, count, true),
      });
      const id = `c${Math.floor(count / 2)}`;
      let step = 0;
      record(
        'Layout',
        `Klassediagram ${count}, rette vinkler, flyt én klasse (genbrug)`,
        measure(
          () => finalMove(store, [id], step++ % 2 ? -20 : 20, 0),
          () => undefined,
        ),
      );
    });
  }
  for (const count of [500, 2000]) {
    it(`mind map ${count}`, () => {
      const doc = asDoc(mindMap(count));
      record(
        'Layout',
        `Mind map ${count}`,
        measure(
          () => mindMapType.layout(doc),
          () => doc,
        ),
      );
    });
  }
});

const MOVE_DOC = 400;

describe('flytning', () => {
  for (const count of [1, 20, 100]) {
    it(`forhåndsvisning ${count}`, () => {
      const store = createEditorStore({ registry, initialDocument: asDoc(classDiagram(MOVE_DOC)) });
      const ids = firstClasses(count);
      record(
        'Flytning (400 klasser, lige linjer)',
        `Forhåndsvisning under træk, ${count} markerede`,
        measure(
          () => previewMove(store, ids, 40, 20),
          () => undefined,
        ),
      );
    });
    it(`endelig flytning ${count}`, () => {
      const doc = asDoc(classDiagram(MOVE_DOC));
      const ids = firstClasses(count);
      record(
        'Flytning (400 klasser, lige linjer)',
        `Endelig flytning, ${count} markerede`,
        measure(
          (store) => finalMove(store, ids, 40, 20),
          () => createEditorStore({ registry, initialDocument: doc }),
        ),
      );
    });
  }
  it('undo og redo af flytning af 100', () => {
    const doc = asDoc(classDiagram(MOVE_DOC));
    const ids = firstClasses(100);
    const moved = () => {
      const store = createEditorStore({ registry, initialDocument: doc });
      finalMove(store, ids, 40, 20);
      return store;
    };
    record(
      'Undo/redo (400 klasser)',
      'Undo af flytning af 100',
      measure((store) => store.getState().undo(), moved),
    );
    record(
      'Undo/redo (400 klasser)',
      'Redo af flytning af 100',
      measure(
        (store) => store.getState().redo(),
        () => {
          const store = moved();
          store.getState().undo();
          return store;
        },
      ),
    );
  });
});

afterAll(() => {
  console.log(`\n${toTable(results)}\n`);
  writeResults(process.env.BENCH_OUT ?? 'bench/.results/node.json', results);
});
