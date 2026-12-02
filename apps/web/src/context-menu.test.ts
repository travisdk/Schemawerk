// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createRegistry, type DiagramType } from '@schemawerk/core';
import {
  canvasMenuItems,
  createEditorStore,
  elementMenuItems,
  type EditorRegistry,
} from '@schemawerk/editor';
import { createErType } from '@schemawerk/diagram-er';
import { createMindMapType } from '@schemawerk/diagram-mindmap';
import { createUmlActivityType } from '@schemawerk/diagram-uml-activity';
import { createUmlClassType } from '@schemawerk/diagram-uml-class';
import { createUmlSequenceType } from '@schemawerk/diagram-uml-sequence';
import { createUmlStateType } from '@schemawerk/diagram-uml-state';
import { createUmlUseCaseType } from '@schemawerk/diagram-uml-usecase';

/**
 * Højreklikmenuens punkter for hver diagramtype: elementmenuen for en markeret node og
 * lærredsmenuen. Punkterne følger diagramtypens egenskaber (kopi, indsæt, tekst, flervalg),
 * så testen kan kontrollere dem uden at åbne en browser.
 */
const types: DiagramType[] = [
  createMindMapType({}),
  createUmlClassType({}),
  createUmlUseCaseType({}),
  createUmlStateType({}),
  createUmlActivityType({}),
  createUmlSequenceType({}),
  createErType({}),
];
// Menuerne bruger ikke typernes React-komponenter, så registret uden dem er nok her.
const registry = createRegistry(types) as unknown as EditorRegistry;
type MenuItem = ReturnType<typeof elementMenuItems>[number];
const ids = (items: readonly MenuItem[]) => items.map((i) => i.id);

const noOpsElement = {
  startEdit: () => undefined,
  copy: () => true,
  duplicate: () => true,
  paste: () => undefined,
  canPaste: false,
  remove: () => undefined,
};
const noOpsCanvas = { paste: () => undefined, canPaste: false, fit: () => undefined };

function storeFor(type: DiagramType) {
  const doc = type.createEmptyDocument();
  const store = createEditorStore({
    registry,
    initialDocument: doc,
    initialFileName: null,
  });
  const first = doc.nodes[0]?.id ?? null;
  store.getState().select(first);
  return { store, first };
}

describe.each(types.map((t) => [t.displayName, t] as const))('højreklikmenu: %s', (_name, type) => {
  it('elementmenuen har slet altid og kopi-punkterne kun når typen kan kopiere', () => {
    const { store, first } = storeFor(type);
    expect(first).not.toBeNull();
    const items = ids(elementMenuItems(store.getState(), noOpsElement));
    expect(items).toContain('delete');
    const clip = ['cut', 'copy', 'duplicate'];
    for (const id of clip) expect(items.includes(id)).toBe(Boolean(type.copy));
  });

  it('redigér-punktet findes når teksten kan redigeres', () => {
    const { store, first } = storeFor(type);
    const editable = type.canEditText?.(store.getState().doc, first ?? '') ?? true;
    expect(ids(elementMenuItems(store.getState(), noOpsElement)).includes('edit')).toBe(editable);
  });

  it('indsæt vises kun når der er noget at indsætte og typen kan indsætte', () => {
    const { store } = storeFor(type);
    const withPaste = {
      ...noOpsElement,
      canPaste: true,
    };
    const items = ids(elementMenuItems(store.getState(), withPaste));
    expect(items.includes('paste')).toBe(Boolean(type.copy) && Boolean(type.paste));
  });

  it('note- og billedpunkterne kommer kun med når værten tilbyder dem', () => {
    const { store } = storeFor(type);
    const plain = ids(elementMenuItems(store.getState(), noOpsElement));
    expect(plain.includes('note')).toBe(false);
    expect(plain.includes('image')).toBe(false);
    const hosted = ids(
      elementMenuItems(store.getState(), {
        ...noOpsElement,
        note: { edit: () => undefined },
        image: { choose: () => undefined, remove: () => undefined, has: () => false },
      }),
    );
    expect(hosted).toContain('note');
    expect(hosted).toContain('image');
  });

  it('lærredsmenuen: markér alle og indsæt her følger typens egenskaber', () => {
    const { store } = storeFor(type);
    const items = ids(
      canvasMenuItems(store.getState(), { x: 0, y: 0 }, { ...noOpsCanvas, canPaste: true }),
    );
    expect(items).toContain('fit');
    const multi = type.multiSelect ?? Boolean(type.moveNode);
    expect(items.includes('select-all')).toBe(multi);
    expect(items.includes('paste-here')).toBe(Boolean(type.paste));
  });
});
