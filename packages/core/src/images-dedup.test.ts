// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { addImageCommand, setNodeImageCommand } from './images-commands';
import { makeAsset } from './images';
import { createDocument, type DiagramDocument } from './model';
import { createHistory, execute, undo } from './history';
import { composite } from './commands';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

function docWithTwoNodes(): DiagramDocument {
  const doc = createDocument({
    id: 'd',
    diagramType: 'mindmap',
    title: 'T',
    now: '2026-01-01T00:00:00.000Z',
  });
  return {
    ...doc,
    nodes: [
      { id: 'a', type: 'mindmap.topic', text: 'A', data: {} },
      { id: 'b', type: 'mindmap.topic', text: 'B', data: {} },
    ],
  } as DiagramDocument;
}

describe('dedup af billeder', () => {
  it('det samme billede på to noder ligger én gang i assets', () => {
    const image = makeAsset(PNG, 'image/png', 10, 10);
    let doc = docWithTwoNodes();
    doc = addImageCommand(doc, image.id, image.asset).apply(doc).doc;
    doc = composite('x', [
      setNodeImageCommand('a', image.id, 40),
      setNodeImageCommand('b', image.id, 40),
    ]).apply(doc).doc;
    expect(Object.keys(doc.assets ?? {})).toHaveLength(1);
    expect(doc.nodes.filter((n) => n.data.image === image.id)).toHaveLength(2);
  });

  it('at lægge samme billede til igen ændrer ikke assets, og undo fortryder det hele', () => {
    const image = makeAsset(PNG, 'image/png', 10, 10);
    const start = docWithTwoNodes();
    const first = execute(
      start,
      createHistory(),
      addImageCommand(start, image.id, image.asset, 'Ny'),
    );
    const again = execute(
      first.doc,
      first.history,
      addImageCommand(first.doc, image.id, image.asset, 'Igen'),
    );
    expect(again.doc.assets).toBe(first.doc.assets);
    const back = undo(again.doc, again.history);
    expect(back?.doc.assets?.[image.id]).toBeDefined();
    const none = back && undo(back.doc, back.history);
    expect(none?.doc.assets).toBeUndefined();
  });
});
