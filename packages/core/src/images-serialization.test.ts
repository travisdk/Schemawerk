// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { addImageCommand, setNodeImageCommand } from './images-commands';
import { bytesToBase64, makeAsset } from './images';
import { createDocument, type DiagramDocument, CURRENT_SCHEMA_VERSION } from './model';
import { parseDocument, serializeDocument } from './serialization';
import { createHistory, execute, redo, undo } from './history';
import { sha256Hex } from './sha256';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const SVG_CLEAN = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>',
);
const SVG_DIRTY = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
);

function withImage(bytes = PNG, mime: 'image/png' | 'image/svg+xml' = 'image/png') {
  const doc = createDocument({
    id: 'd',
    diagramType: 'mindmap',
    title: 'T',
    now: '2026-01-01T00:00:00.000Z',
  });
  const image = makeAsset(bytes, mime, 10, 10);
  const root = {
    id: 'n1',
    type: 'mindmap.root',
    text: 'R',
    data: { image: image.id, imageWidth: 40 },
  };
  return { ...doc, nodes: [root], assets: { [image.id]: image.asset } } as DiagramDocument;
}

describe('filformatet med billeder', () => {
  it('et dokument med billede gemmes og læses igen med det samme billede', () => {
    const doc = withImage();
    const parsed = parseDocument(serializeDocument(doc));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.document.assets).toEqual(doc.assets);
  });

  it('uden billeder skrives ingen assets-sektion', () => {
    const text = serializeDocument(createDocument({ id: 'd', diagramType: 'mindmap', title: 'T' }));
    expect(text).not.toContain('"assets"');
    expect(JSON.parse(text).schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('ubrugte billeder fjernes ved gem', () => {
    const doc = withImage();
    const extra = makeAsset(new Uint8Array([9, 9, 9]), 'image/png', 1, 1);
    const withExtra = { ...doc, assets: { ...doc.assets, [extra.id]: extra.asset } };
    const saved = JSON.parse(serializeDocument(withExtra));
    expect(Object.keys(saved.assets)).toEqual([makeAsset(PNG, 'image/png', 10, 10).id]);
  });

  it('en fil fra version 2 (uden billeder) migreres til nuværende version med tomt billedsæt', () => {
    const v2 = JSON.stringify({
      format: 'schemawerk',
      schemaVersion: 2,
      id: 'd',
      diagramType: 'mindmap',
      metadata: { title: 'T', createdAt: '', modifiedAt: '' },
      nodes: [],
      edges: [],
      styles: {},
    });
    const parsed = parseDocument(v2);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.document.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(parsed.document.assets).toBeUndefined();
      expect(parsed.migratedFrom).toBe(2);
    }
  });

  it('et billede der ikke passer til sit id (beskadiget fil) afvises med en besked', () => {
    const text = serializeDocument(withImage());
    const tampered = text.replace(
      /"hash": "[0-9a-f]+"/,
      '"hash": "' + sha256Hex(new Uint8Array([1])) + '"',
    );
    const parsed = parseDocument(tampered);
    expect(parsed.ok).toBe(false);
  });

  it('en billedtype der ikke matcher indholdet afvises', () => {
    const text = serializeDocument(withImage());
    const parsed = parseDocument(text.replace('"image/png"', '"image/jpeg"'));
    expect(parsed.ok).toBe(false);
  });

  it('en SVG med script afvises ved indlæsning (den skal være renset før den gemmes)', () => {
    const dirty = { ...makeAsset(SVG_DIRTY, 'image/svg+xml', 1, 1) };
    const doc = {
      ...createDocument({ id: 'd', diagramType: 'mindmap', title: 'T' }),
      assets: { [dirty.id]: dirty.asset },
    } as DiagramDocument;
    const parsed = parseDocument(
      JSON.stringify({
        format: 'schemawerk',
        schemaVersion: 3,
        id: 'd',
        diagramType: 'mindmap',
        metadata: doc.metadata,
        nodes: [],
        edges: [],
        styles: {},
        assets: doc.assets,
      }),
    );
    expect(parsed.ok).toBe(false);
  });

  it('en ren SVG kan gemmes og læses', () => {
    const clean = withImage(SVG_CLEAN, 'image/svg+xml');
    expect(parseDocument(serializeDocument(clean)).ok).toBe(true);
  });

  it('for stort billede (over 2 MB) afvises ved indlæsning', () => {
    const big = new Uint8Array(2_000_001);
    big.set(PNG);
    const asset = {
      mime: 'image/png',
      width: 1,
      height: 1,
      hash: sha256Hex(big),
      data: bytesToBase64(big),
    };
    const parsed = parseDocument(
      JSON.stringify({
        format: 'schemawerk',
        schemaVersion: 3,
        id: 'd',
        diagramType: 'mindmap',
        metadata: { title: 'T', createdAt: '', modifiedAt: '' },
        nodes: [],
        edges: [],
        styles: {},
        assets: { [`img-${asset.hash.slice(0, 24)}`]: asset },
      }),
    );
    expect(parsed.ok).toBe(false);
  });
});

describe('billedkommandoer fortrydes og gentages', () => {
  it('tilføj billede og sæt det på en node, så undo og redo virker', () => {
    const doc = createDocument({ id: 'd', diagramType: 'mindmap', title: 'T' });
    const root = { id: 'n1', type: 'mindmap.root', text: 'R', data: {} };
    const start = { ...doc, nodes: [root] };
    const image = makeAsset(PNG, 'image/png', 10, 10);
    let history = createHistory();
    let step = execute(start, history, addImageCommand(start, image.id, image.asset));
    step = execute(step.doc, step.history, setNodeImageCommand('n1', image.id, 40));
    expect(step.doc.nodes[0]?.data.image).toBe(image.id);
    expect(step.doc.assets?.[image.id]).toBeDefined();
    const back = undo(step.doc, step.history);
    expect(back?.doc.nodes[0]?.data.image).toBeUndefined();
    const again = back && redo(back.doc, back.history);
    expect(again?.doc.nodes[0]?.data.image).toBe(image.id);
    expect(again?.doc.nodes[0]?.data.imageWidth).toBe(40);
    history = createHistory();
    void history;
  });

  it('fjern billede: noden får intet billede, og undo sætter det tilbage', () => {
    const doc = withImage();
    const step = execute(doc, createHistory(), setNodeImageCommand('n1', null));
    expect(step.doc.nodes[0]?.data.image).toBeUndefined();
    const back = undo(step.doc, step.history);
    expect(back?.doc.nodes[0]?.data.image).toBeDefined();
  });
});
