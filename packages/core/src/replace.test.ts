// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { composite, insertNode } from './commands';
import { createHistory, execute, undo, redo } from './history';
import { createDocument } from './model';
import { replaceDocument } from './replace';

const node = (id: string) => ({ id, type: 't', text: id, data: {} });

describe('replaceDocument', () => {
  const base = createDocument({ id: 'd', diagramType: 'x', title: 'A', nodes: [node('a')] });
  const incoming = createDocument({
    id: 'other',
    diagramType: 'y',
    title: 'B',
    nodes: [node('b'), node('c')],
  });

  it('erstatter indholdet men bevarer id og diagramtype', () => {
    const { doc } = replaceDocument(incoming, 'Ændring udefra').apply(base);
    expect(doc.nodes.map((n) => n.id)).toEqual(['b', 'c']);
    expect(doc.metadata.title).toBe('B');
    expect(doc.id).toBe('d');
    expect(doc.diagramType).toBe('x');
  });

  it('fortrydes og gentages som ét trin', () => {
    const step = execute(base, createHistory(), replaceDocument(incoming, 'Ændring udefra'));
    expect(step.doc.nodes).toHaveLength(2);
    const back = undo(step.doc, step.history);
    expect(back?.doc).toEqual(base);
    const forward = back && redo(back.doc, back.history);
    expect(forward?.doc.nodes.map((n) => n.id)).toEqual(['b', 'c']);
  });

  it('kan indgå i en sammensat kommando', () => {
    const command = composite('x', [replaceDocument(incoming, 'r'), insertNode(node('d2'))]);
    expect(command.apply(base).doc.nodes).toHaveLength(3);
  });
});
