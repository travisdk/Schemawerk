// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  importResult,
  applyEffect,
  handleKey,
  parseDocument,
  serializeDocument,
  createRegistry,
  type DiagramDocument,
  type EditorContext,
} from '@schemawerk/core';
import { ROOT_NODE } from './constants';
import { layoutMindMap } from './layout';
import { buildTree, childrenOf } from './tree';
import { createMindMapType } from './type';
import { validateMindMap } from './validate';
import { docFromOutline, o } from './test-utils';

const type = createMindMapType({});

function ctx(doc: DiagramDocument, selection: string | null): EditorContext {
  return { doc, layout: layoutMindMap(doc), selection };
}

function press(
  state: { doc: DiagramDocument; selection: string | null },
  key: string,
  mods: Partial<{ shift: boolean; mod: boolean; alt: boolean }> = {},
) {
  const c = ctx(state.doc, state.selection);
  const effect = handleKey(type, c, { key, shift: false, mod: false, alt: false, ...mods });
  return { ...applyEffect(c, effect), effect };
}

describe('mind map-diagramtypen', () => {
  it('nyt dokument har én central rodnode og er gyldigt', () => {
    const doc = type.createEmptyDocument();
    expect(doc.nodes).toHaveLength(1);
    expect(doc.nodes[0]?.type).toBe(ROOT_NODE);
    expect(doc.diagramType).toBe('mindmap');
    expect(type.validate(doc)).toEqual([]);
    expect(type.defaultSelection(doc)).toBe(doc.nodes[0]?.id);
  });

  it('kan gemmes og indlæses med validering gennem registret', () => {
    const doc = docFromOutline(o('Rod', o('A', o('A1')), o('B')));
    const registry = createRegistry([type]);
    expect(parseDocument(serializeDocument(doc), { registry })).toEqual({
      ok: true,
      document: doc,
    });
  });
});

describe('tastatur', () => {
  it('Tab opretter et barn og sætter det i redigering som ny node', () => {
    const doc = docFromOutline(o('Rod'));
    const result = press({ doc, selection: 'r' }, 'Tab');
    const tree = buildTree(result.doc);
    const [child] = childrenOf(tree, 'r');
    expect(child).toBeDefined();
    expect(result.selection).toBe(child);
    expect(result.effect?.edit).toEqual({ nodeId: child, fresh: true });
  });

  it('Enter opretter søskende, men et barn på roden', () => {
    const doc = docFromOutline(o('Rod', o('A')));
    const sibling = press({ doc, selection: 'r.0' }, 'Enter');
    expect(childrenOf(buildTree(sibling.doc), 'r')).toHaveLength(2);
    const onRoot = press({ doc, selection: 'r' }, 'Enter');
    expect(childrenOf(buildTree(onRoot.doc), 'r')).toHaveLength(2);
    expect(buildTree(onRoot.doc).parent.get(onRoot.selection ?? '')).toBe('r');
  });

  it('Delete og Backspace sletter undertræ og vælger en nabo; roden bliver', () => {
    const doc = docFromOutline(o('Rod', o('A', o('A1')), o('B'), o('C')));
    const del = press({ doc, selection: 'r.1' }, 'Delete');
    expect(del.doc.nodes.map((n) => n.id)).not.toContain('r.1');
    expect(del.selection).toBe('r.2');
    const back = press({ doc, selection: 'r.0' }, 'Backspace');
    expect(back.doc.nodes.map((n) => n.id).sort()).toEqual(['r', 'r.1', 'r.2']);
    const root = press({ doc, selection: 'r' }, 'Delete');
    expect(root.effect).toBeNull();
    expect(root.doc).toBe(doc);
  });

  it('Mellemrum folder ind og ud', () => {
    const doc = docFromOutline(o('Rod', o('A', o('A1'))));
    const folded = press({ doc, selection: 'r.0' }, ' ');
    expect(layoutMindMap(folded.doc).nodes.has('r.0.0')).toBe(false);
    const unfolded = press(folded, ' ');
    expect(layoutMindMap(unfolded.doc).nodes.has('r.0.0')).toBe(true);
  });

  it('F2 starter redigering af eksisterende tekst', () => {
    const doc = docFromOutline(o('Rod', o('A')));
    expect(press({ doc, selection: 'r.0' }, 'F2').effect?.edit).toEqual({ nodeId: 'r.0' });
  });

  it('piletaster navigerer ud fra layoutet på begge sider af roden', () => {
    // r.0 og r.2 ender til højre, r.1 og r.3 til venstre.
    const doc = docFromOutline(
      o('Rod', o('H1', o('H1a'), o('H1b')), o('V1', o('V1a')), o('H2'), o('V2')),
    );
    let s = { doc, selection: 'r' as string | null };
    s = press(s, 'ArrowRight');
    expect(['r.0', 'r.2']).toContain(s.selection);
    s = { doc, selection: 'r.0' };
    expect(press(s, 'ArrowDown').selection).toBe('r.2');
    expect(press({ doc, selection: 'r.2' }, 'ArrowUp').selection).toBe('r.0');
    const child = press(s, 'ArrowRight').selection;
    expect(['r.0.0', 'r.0.1']).toContain(child);
    expect(press({ doc, selection: 'r.0.0' }, 'ArrowLeft').selection).toBe('r.0');
    expect(press({ doc, selection: 'r.0.0' }, 'ArrowDown').selection).toBe('r.0.1');
    // Venstre side: pil til venstre går væk fra roden, pil til højre mod den.
    expect(press({ doc, selection: 'r.1' }, 'ArrowLeft').selection).toBe('r.1.0');
    expect(press({ doc, selection: 'r.1' }, 'ArrowRight').selection).toBe('r');
    expect(['r.1', 'r.3']).toContain(press({ doc, selection: 'r' }, 'ArrowLeft').selection);
    // Uden markering vælges roden.
    expect(press({ doc, selection: null }, 'ArrowUp').selection).toBe('r');
  });

  it('navigerer ikke ind i en foldet gren', () => {
    const doc = docFromOutline(o('Rod', o('A', o('A1'))));
    const folded = press({ doc, selection: 'r.0' }, ' ');
    expect(press(folded, 'ArrowRight').effect).toBeNull();
  });

  it('ukendte taster og modifikatorer gør ingenting', () => {
    const doc = docFromOutline(o('Rod'));
    expect(press({ doc, selection: 'r' }, 'Tab', { mod: true }).effect).toBeNull();
    expect(press({ doc, selection: 'r' }, 'q').effect).toBeNull();
  });
});

describe('træk og slip, indsæt og farve', () => {
  it('dropNode flytter en gren under målet', () => {
    const doc = docFromOutline(o('Rod', o('A', o('A1')), o('B')));
    const c = ctx(doc, 'r.0');
    const next = applyEffect(c, type.dropNode?.(c, 'r.0', 'r.1') ?? null);
    expect(buildTree(next.doc).parent.get('r.0')).toBe('r.1');
    expect(type.dropNode?.(c, 'r.0', 'r.0.0')).toBeNull();
    expect(type.canDrag?.(doc, 'r')).toBe(false);
    expect(type.canDrag?.(doc, 'r.0')).toBe(true);
  });

  it('pasteText indsætter en outline under markeringen', () => {
    const doc = docFromOutline(o('Rod', o('A')));
    const c = ctx(doc, 'r.0');
    const next = applyEffect(c, type.pasteText?.(c, '- X\n  - Y\n- Z') ?? null);
    expect(childrenOf(buildTree(next.doc), 'r.0')).toHaveLength(2);
    expect(validateMindMap(next.doc)).toEqual([]);
  });

  it('setColor og currentColor arbejder på markeringen', () => {
    const doc = docFromOutline(o('Rod', o('A')));
    const c = ctx(doc, 'r.0');
    const colored = applyEffect(c, type.setColor?.(c, 'teal') ?? null);
    expect(type.currentColor?.(ctx(colored.doc, 'r.0'))).toBe('teal');
  });

  it('eksporterer og importerer Markdown via interfacet', () => {
    const doc = docFromOutline(o('Rod', o('A', o('A1'))));
    const md = type.textExports?.[0]?.export(doc) ?? '';
    const imported = type.textImports?.[0]?.import(md);
    expect(imported && type.textExports?.[0]?.export(importResult(imported).document)).toBe(md);
  });
});
