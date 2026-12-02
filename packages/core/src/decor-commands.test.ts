// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createDocument } from './model';
import type { DiagramDocument, DiagramNode } from './model';
import {
  addIconsCommand,
  clearDecorCommand,
  clearIconsCommand,
  clearMarkerCategoryCommand,
  setMarkerCommand,
} from './decor-commands';

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a value');
  return value;
}

function docWith(nodes: { id: string; data?: Record<string, unknown> }[]): DiagramDocument {
  return createDocument({
    id: 'doc-1',
    diagramType: 'mindmap',
    title: 'Test',
    nodes: nodes.map((n) => ({
      id: n.id,
      type: 'mindmap.topic',
      text: n.id,
      data: (n.data ?? {}) as DiagramNode['data'],
    })),
    edges: [],
  });
}

const dataOf = (doc: DiagramDocument, id: string) => doc.nodes.find((n) => n.id === id)?.data;

/** Kører kommandoen og dens fortrydelse; returnerer dokumentet efter begge. */
function applyAndUndo(
  doc: DiagramDocument,
  command: NonNullable<ReturnType<typeof setMarkerCommand>>,
) {
  const result = command.apply(doc);
  return { after: result.doc, undone: result.inverse.apply(result.doc).doc };
}

describe('ikon- og markørkommandoer', () => {
  it('sætter en markør på flere elementer i én kommando, og fortryd giver det oprindelige tilbage', () => {
    const doc = docWith([{ id: 'a' }, { id: 'b' }, { id: 'c', data: { markers: ['flag:red'] } }]);
    const command = setMarkerCommand(doc, ['a', 'b'], 'priority:2');
    expect(command).not.toBeNull();
    const { after, undone } = applyAndUndo(doc, must(command));
    expect(dataOf(after, 'a')?.markers).toEqual(['priority:2']);
    expect(dataOf(after, 'b')?.markers).toEqual(['priority:2']);
    expect(dataOf(after, 'c')?.markers).toEqual(['flag:red']);
    expect(undone).toEqual(doc);
  });

  it('en ny markør i samme kategori erstatter den gamle, andre kategorier bliver stående', () => {
    const doc = docWith([{ id: 'a', data: { markers: ['priority:1', 'status:yes'] } }]);
    const result = must(setMarkerCommand(doc, ['a'], 'priority:7')).apply(doc).doc;
    expect(dataOf(result, 'a')?.markers).toEqual(['priority:7', 'status:yes']);
  });

  it('fjerner en hel kategori og lader resten stå', () => {
    const doc = docWith([{ id: 'a', data: { markers: ['priority:3', 'face:happy'] } }]);
    const command = must(clearMarkerCategoryCommand(doc, ['a'], 'priority'));
    const { after, undone } = applyAndUndo(doc, command);
    expect(dataOf(after, 'a')?.markers).toEqual(['face:happy']);
    expect(undone).toEqual(doc);
  });

  it('returnerer null når intet ændrer sig (markøren er der allerede)', () => {
    const doc = docWith([{ id: 'a', data: { markers: ['flag:blue'] } }]);
    expect(setMarkerCommand(doc, ['a'], 'flag:blue')).toBeNull();
    expect(clearMarkerCategoryCommand(doc, ['a'], 'status')).toBeNull();
  });

  it('tilføjer ikoner til sidst og fortryd giver de oprindelige ikoner', () => {
    const doc = docWith([{ id: 'a', data: { icons: ['lucide:star'] } }, { id: 'b' }]);
    const command = must(addIconsCommand(doc, ['a', 'b'], ['lucide:rocket', 'emoji:🍕']));
    const { after, undone } = applyAndUndo(doc, command);
    expect(dataOf(after, 'a')?.icons).toEqual(['lucide:star', 'lucide:rocket', 'emoji:🍕']);
    expect(dataOf(after, 'b')?.icons).toEqual(['lucide:rocket', 'emoji:🍕']);
    expect(undone).toEqual(doc);
  });

  it('rydder ikoner uden at røre markører, og clearDecor rydder begge', () => {
    const doc = docWith([{ id: 'a', data: { icons: ['lucide:star'], markers: ['face:sad'] } }]);
    const onlyIcons = must(clearIconsCommand(doc, ['a'])).apply(doc).doc;
    expect(dataOf(onlyIcons, 'a')?.icons).toBeUndefined();
    expect(dataOf(onlyIcons, 'a')?.markers).toEqual(['face:sad']);
    const both = must(clearDecorCommand(doc, ['a'])).apply(doc).doc;
    expect(dataOf(both, 'a')?.icons).toBeUndefined();
    expect(dataOf(both, 'a')?.markers).toBeUndefined();
  });
});
