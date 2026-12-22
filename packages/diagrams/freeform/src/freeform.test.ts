// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type Command, type DiagramDocument, type Rect } from '@schemawerk/core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addIcon,
  addLine,
  addShape,
  addTextBox,
  align,
  appearanceOf,
  clearAppearance,
  copyAppearance,
  distribute,
  equalize,
  forgetCopiedAppearance,
  group,
  groupMembers,
  LINE_EDGE,
  moveElements,
  nodeById,
  pasteAppearance,
  recentColors,
  removeElements,
  reorder,
  setAppearance,
  setLocked,
  ungroup,
} from './index';

const blank = (): DiagramDocument =>
  createDocument({ id: 'd', diagramType: 'freeform', title: 'Test', now: '2026-01-01T00:00:00Z' });
const run = (doc: DiagramDocument, command: Command | null): DiagramDocument => {
  expect(command).not.toBeNull();
  return (command as Command).apply(doc).doc;
};

function three(): DiagramDocument {
  let doc = blank();
  for (const [id, x, y] of [
    ['a', 0, 0],
    ['b', 192, 96],
    ['c', 480, 48],
  ] as const)
    doc = run(doc, addShape('rectangle', id, { x, y }, id).command);
  return doc;
}

const ids = (doc: DiagramDocument) => doc.nodes.map((n) => n.id);

describe('elementer og linjer', () => {
  it('tilføjer figurer, tekstbokse og ikoner', () => {
    let doc = run(blank(), addShape('ellipse', 'Hej', { x: 10, y: 20 }, 's').command);
    doc = run(doc, addTextBox('Note', { x: 0, y: 0 }, 't').command);
    doc = run(doc, addIcon('lucide:server', { x: 100, y: 100 }, 64, 'i').command);
    expect(nodeById(doc, 's')?.data.shape).toBe('ellipse');
    expect(nodeById(doc, 't')?.data.shape).toBe('text');
    expect(nodeById(doc, 'i')?.data).toMatchObject({
      icon: 'lucide:server',
      width: 64,
      height: 64,
    });
  });

  it('forbinder figurer, og en fri ende bliver et punkt der fjernes igen', () => {
    let doc = three();
    doc = run(
      doc,
      addLine(doc, { node: 'a' }, { node: 'b' }, { kind: 'curved' }, 'l1')?.command ?? null,
    );
    expect(doc.edges[0]).toMatchObject({ id: 'l1', type: LINE_EDGE, source: 'a', target: 'b' });
    doc = run(
      doc,
      addLine(doc, { node: 'c' }, { at: { x: 800, y: 40 } }, {}, 'l2')?.command ?? null,
    );
    const free = doc.edges[1]?.target as string;
    expect(nodeById(doc, free)?.type).toBe('freeform.point');
    doc = run(doc, removeElements(doc, ['l2']));
    expect(nodeById(doc, free)).toBeUndefined();
  });

  it('afviser en linje fra et element til sig selv', () => {
    const doc = three();
    expect(addLine(doc, { node: 'a' }, { node: 'a' })).toBeNull();
  });

  it('flytter figurer og lader låste stå', () => {
    let doc = three();
    doc = run(doc, setLocked(doc, ['a'], true));
    const moved = run(
      doc,
      moveElements(
        doc,
        new Map([
          ['a', { x: 40, y: 40 }],
          ['b', { x: 240, y: 120 }],
        ]),
      ),
    );
    expect(nodeById(moved, 'a')?.data.x).toBe(0);
    expect(nodeById(moved, 'b')?.data.x).toBe(240);
  });
});

describe('udseende', () => {
  beforeEach(() => forgetCopiedAppearance());

  it('virker på alle markerede på én gang, med frie farver og husker dem', () => {
    let doc = three();
    doc = run(doc, addLine(doc, { node: 'a' }, { node: 'b' }, {}, 'l')?.command ?? null);
    doc = run(
      doc,
      setAppearance(doc, ['a', 'b', 'l'], {
        fill: '#FFAA00',
        stroke: 'blue',
        dash: 'dashed',
        opacity: 0.5,
      }),
    );
    expect(appearanceOf(nodeById(doc, 'a') as never)).toMatchObject({
      fill: '#ffaa00',
      stroke: 'blue',
      dash: 'dashed',
    });
    // En linje har ingen fyldfarve.
    expect(appearanceOf(doc.edges[0] as never)).toEqual({
      stroke: 'blue',
      dash: 'dashed',
      opacity: 0.5,
    });
    expect(recentColors(doc)).toEqual(['#ffaa00']);
  });

  it('afviser ugyldige farver og ændrer intet, når intet er nyt', () => {
    const doc = three();
    expect(setAppearance(doc, ['a'], { fill: 'rød' })).toBeNull();
    const done = run(doc, setAppearance(doc, ['a'], { bold: true }));
    expect(setAppearance(done, ['a'], { bold: true })).toBeNull();
  });

  it('kopierer og indsætter udseende på tværs af figurer og linjer, så langt det giver mening', () => {
    let doc = three();
    doc = run(doc, addLine(doc, { node: 'a' }, { node: 'b' }, {}, 'l')?.command ?? null);
    doc = run(
      doc,
      setAppearance(doc, ['a'], {
        fill: '#112233',
        stroke: '#445566',
        strokeWidth: 3,
        italic: true,
      }),
    );
    copyAppearance(nodeById(doc, 'a') as never);
    doc = run(doc, pasteAppearance(doc, ['b', 'l']));
    expect(appearanceOf(nodeById(doc, 'b') as never)).toMatchObject({
      fill: '#112233',
      italic: true,
    });
    expect(appearanceOf(doc.edges[0] as never)).toEqual({
      stroke: '#445566',
      strokeWidth: 3,
      italic: true,
    });
  });

  it('nulstiller udseendet', () => {
    let doc = three();
    doc = run(doc, setAppearance(doc, ['a'], { fill: '#112233' }));
    doc = run(doc, clearAppearance(doc, ['a']));
    expect(appearanceOf(nodeById(doc, 'a') as never)).toEqual({});
  });

  it('fortrydes som ét trin', () => {
    const doc = three();
    const command = setAppearance(doc, ['a', 'b'], { fill: '#112233' }) as Command;
    const result = command.apply(doc);
    expect(result.inverse.apply(result.doc).doc.nodes).toEqual(doc.nodes);
  });
});

describe('ordning, grupper og lås', () => {
  it('flytter forrest, bagerst og et trin', () => {
    const doc = three();
    expect(ids(run(doc, reorder(doc, ['a'], 'front')))).toEqual(['b', 'c', 'a']);
    expect(ids(run(doc, reorder(doc, ['c'], 'back')))).toEqual(['c', 'a', 'b']);
    expect(ids(run(doc, reorder(doc, ['a'], 'forward')))).toEqual(['b', 'a', 'c']);
    expect(ids(run(doc, reorder(doc, ['c'], 'backward')))).toEqual(['a', 'c', 'b']);
    expect(reorder(doc, ['c'], 'front')).toBeNull();
    expect(reorder(doc, ['a'], 'backward')).toBeNull();
  });

  it('flytter flere på én gang og bevarer deres indbyrdes orden', () => {
    const doc = three();
    expect(ids(run(doc, reorder(doc, ['a', 'b'], 'front')))).toEqual(['c', 'a', 'b']);
    expect(ids(run(doc, reorder(doc, ['a', 'b'], 'forward')))).toEqual(['c', 'a', 'b']);
  });

  it('fortryder en ændret rækkefølge', () => {
    const doc = three();
    const result = (reorder(doc, ['a'], 'front') as Command).apply(doc);
    expect(ids(result.inverse.apply(result.doc).doc)).toEqual(['a', 'b', 'c']);
  });

  it('grupperer og opløser; en gruppe følger med, når ét medlem er valgt', () => {
    let doc = three();
    doc = run(doc, group(doc, ['a', 'b']));
    expect(groupMembers(doc, 'a')).toEqual(['a', 'b']);
    expect(ids(run(doc, reorder(doc, ['a'], 'front')))).toEqual(['c', 'a', 'b']);
    expect(group(doc, ['c'])).toBeNull();
    doc = run(doc, ungroup(doc, ['b']));
    expect(groupMembers(doc, 'a')).toEqual([]);
    expect(ungroup(doc, ['a'])).toBeNull();
  });

  it('låser hele gruppen, nægter at slette og låser op igen', () => {
    let doc = three();
    doc = run(doc, group(doc, ['a', 'b']));
    doc = run(doc, setLocked(doc, ['a'], true));
    expect(nodeById(doc, 'b')?.data.locked).toBe(true);
    expect(removeElements(doc, ['a', 'b'])).toBeNull();
    const rest = run(doc, removeElements(doc, ['a', 'c']));
    expect(ids(rest)).toEqual(['a', 'b']);
    expect(setLocked(doc, ['a'], true)).toBeNull();
    doc = run(doc, setLocked(doc, ['b'], false));
    expect(nodeById(doc, 'a')?.data.locked).toBeUndefined();
  });
});

describe('justering og fordeling', () => {
  const frames = (): Map<string, Rect> =>
    new Map([
      ['a', { x: 0, y: 0, width: 100, height: 40 }],
      ['b', { x: 192, y: 96, width: 60, height: 80 }],
      ['c', { x: 480, y: 48, width: 120, height: 20 }],
    ]);
  const apply = (command: Command | null) => {
    const doc = three();
    return run(doc, command);
  };

  it('justerer til kanter og midter', () => {
    const left = apply(align(frames(), 'left'));
    expect(['a', 'b', 'c'].map((id) => nodeById(left, id)?.data.x)).toEqual([0, 0, 0]);
    const right = apply(align(frames(), 'right'));
    expect(['a', 'b', 'c'].map((id) => nodeById(right, id)?.data.x)).toEqual([500, 540, 480]);
    const middle = apply(align(frames(), 'middle'));
    expect(nodeById(middle, 'b')?.data.y).toBe(48);
    const top = apply(align(frames(), 'top'));
    expect(nodeById(top, 'b')?.data.y).toBe(0);
    const bottom = apply(align(frames(), 'bottom'));
    expect(nodeById(bottom, 'a')?.data.y).toBe(136);
    const center = apply(align(frames(), 'center'));
    expect(nodeById(center, 'c')?.data.x).toBe(240);
  });

  it('fordeler tre med lige stor afstand og lader de yderste stå', () => {
    const horizontal = apply(distribute(frames(), 'horizontal'));
    expect(['a', 'b', 'c'].map((id) => nodeById(horizontal, id)?.data.x)).toEqual([0, 260, 480]);
    const vertical = apply(distribute(frames(), 'vertical'));
    expect(nodeById(vertical, 'a')?.data.y).toBe(0);
    expect(nodeById(vertical, 'c')?.data.y).toBe(58);
  });

  it('fordeler ikke færre end tre og justerer ikke ét element', () => {
    const two = new Map([...frames()].slice(0, 2));
    expect(distribute(two, 'horizontal')).toBeNull();
    expect(align(new Map([...frames()].slice(0, 1)), 'left')).toBeNull();
  });

  it('gør lige brede, høje eller store', () => {
    const width = apply(equalize(frames(), 'width'));
    expect(nodeById(width, 'a')?.data).toMatchObject({ width: 120 });
    expect(nodeById(width, 'a')?.data.height).toBeUndefined();
    const size = apply(equalize(frames(), 'size'));
    expect(nodeById(size, 'c')?.data).toMatchObject({ width: 120, height: 80 });
  });

  it('gør intet, når alt allerede passer', () => {
    const same = new Map([
      ['a', { x: 0, y: 0, width: 10, height: 10 }],
      ['b', { x: 20, y: 0, width: 10, height: 10 }],
    ]);
    expect(equalize(same, 'size')).toBeNull();
    expect(align(same, 'top')).toBeNull();
  });
});
