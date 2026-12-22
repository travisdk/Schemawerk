// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createDocument, type DiagramDocument, type EditorContext } from '@schemawerk/core';
import { arrangeCommand } from './arrange';
import { BOUNDARY, C4_TYPE_ID } from './constants';
import { frameClashes } from './frames';
import { layoutC4 } from './layout';
import { moveElement } from './move';
import { c4Levels } from './levels';
import { importMacros } from './text-import';
import { exportPlantUml } from './text-export';
import { buildC4Example, C4_EXAMPLES } from './examples/index';

/** Alle klynger på alle niveauer (et ikke-medlem der overlapper en grænse eller zone). */
function clashesEverywhere(doc: DiagramDocument) {
  return c4Levels.scopes(doc).flatMap((scope) => frameClashes(doc, scope));
}

function contextAt(doc: DiagramDocument, scope: string | null): EditorContext {
  return { doc, layout: layoutC4(doc, { scope }), selection: null, scope };
}

const webshopExample = C4_EXAMPLES.find((e) => e.id === 'webshop');
const webshop = () => {
  if (!webshopExample) throw new Error('ingen webshop-eksempel');
  return buildC4Example(webshopExample, 'da');
};

describe('ikke-medlemmer holdes uden for grænser', () => {
  for (const example of C4_EXAMPLES)
    for (const locale of ['da', 'en']) {
      it(`${example.id} (${locale}): ingen klynger på noget niveau, som bygget og efter Arrangér`, () => {
        const built = buildC4Example(example, locale);
        expect(clashesEverywhere(built)).toEqual([]);
        let arranged = built;
        for (const scope of c4Levels.scopes(built)) {
          const command = arrangeCommand(arranged, scope);
          if (command) arranged = command.apply(arranged).doc;
        }
        expect(clashesEverywhere(arranged)).toEqual([]);
      });
    }

  it('en importeret C4-PlantUML-tekst af webshoppen har ingen klynger', () => {
    const imported = importMacros(exportPlantUml(webshop())).document;
    expect(clashesEverywhere(imported)).toEqual([]);
  });

  it('et element slippet halvt inde i en grænse, med midten udenfor, ligger helt udenfor og bliver ikke medlem', () => {
    const doc = webshop();
    const frame = layoutC4(doc, { scope: 'n3' }).nodes.get(boundaryId(doc));
    const element = layoutC4(doc, { scope: 'n3' }).nodes.get('n4');
    expect(frame && element).toBeTruthy();
    if (!frame || !element) return;
    // Venstre kant inde i grænsen, men elementets midte udenfor, så det ikke bliver medlem.
    const to = { x: frame.x + frame.width - 20, y: frame.y + 100 };
    const command = moveElement(contextAt(doc, 'n3'), 'n4', to);
    expect(command).not.toBeNull();
    const after = command?.apply(doc).doc ?? doc;
    expect(after.nodes.find((n) => n.id === 'n4')?.data.zone).toBeUndefined();
    expect(clashesEverywhere(after)).toEqual([]);
  });

  it('et element flyttet ind i en grænse gør den større, og de ikke-medlemmer der nu ligger i den skubbes ud', () => {
    const doc = webshop();
    const frame = layoutC4(doc, { scope: 'n3' }).nodes.get(boundaryId(doc));
    if (!frame) throw new Error('ingen grænse');
    // E-mail står udenfor. Flyttes det helt ind i grænsen, bliver det medlem.
    const to = { x: frame.x + 60, y: frame.y + frame.height - 200 };
    const command = moveElement(contextAt(doc, 'n3'), 'n5', to);
    const after = command?.apply(doc).doc ?? doc;
    expect(after.nodes.find((n) => n.id === 'n5')?.data.zone).toBe(boundaryId(doc));
    expect(clashesEverywhere(after)).toEqual([]);
  });
});

function boundaryId(doc: DiagramDocument): string {
  const node = doc.nodes.find((n) => n.type === BOUNDARY);
  if (!node) throw new Error('ingen grænse i eksemplet');
  return node.id;
}

it('et tomt C4-dokument har ingen klynger', () => {
  const empty = createDocument({
    id: 'empty',
    diagramType: C4_TYPE_ID,
    title: 'Tom',
    now: '2026-01-01T00:00:00.000Z',
  });
  expect(clashesEverywhere(empty)).toEqual([]);
});
