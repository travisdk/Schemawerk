// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  createHistory,
  execute,
  redo,
  undo,
  type Command,
  type DiagramDocument,
} from '@schemawerk/core';
import {
  addChild,
  addSibling,
  canMoveSubtree,
  deleteSubtree,
  insertOutline,
  moveSubtree,
  normalizeText,
  setBranchColor,
  setTopicText,
  toggleCollapse,
} from './commands';
import { toOutline } from './markdown';
import { assignSides, buildTree, childrenOf } from './tree';
import { validateMindMap } from './validate';
import { docFromOutline, o } from './test-utils';

const apply = (doc: DiagramDocument, command: Command | null) => {
  if (!command) throw new Error('forventede en kommando');
  return command.apply(doc).doc;
};

function sample() {
  return docFromOutline(o('Rod', o('A', o('A1'), o('A2', o('A2x'))), o('B'), o('C', o('C1'))));
}

describe('oprettelse', () => {
  it('addChild tilføjer et sidste barn og bevarer et gyldigt træ', () => {
    const doc = sample();
    const { command, nodeId } = addChild(doc, 'r.0', {
      id: 'new',
      edgeId: 'enew',
      text: '  Ny \n idé ',
    });
    const next = apply(doc, command);
    const tree = buildTree(next);
    expect(childrenOf(tree, 'r.0')).toEqual(['r.0.0', 'r.0.1', 'new']);
    expect(next.nodes.find((n) => n.id === nodeId)?.text).toBe('Ny idé');
    expect(validateMindMap(next)).toEqual([]);
  });

  it('nye hovedgrene lægges på den side der har færrest', () => {
    let doc = docFromOutline(o('Rod'));
    for (let i = 0; i < 7; i++) doc = apply(doc, addChild(doc, 'r').command);
    const sides = [...assignSides(buildTree(doc)).values()];
    const right = sides.filter((s) => s === 'right').length;
    const left = sides.filter((s) => s === 'left').length;
    expect(right + left).toBe(7);
    expect(Math.abs(right - left)).toBeLessThanOrEqual(1);
  });

  it('addChild på en foldet node folder den ud i samme kommando', () => {
    let doc = apply(sample(), toggleCollapse(sample(), 'r.0'));
    doc = apply(doc, addChild(doc, 'r.0').command);
    expect(doc.nodes.find((n) => n.id === 'r.0')?.data.collapsed).toBeUndefined();
  });

  it('addSibling indsætter lige efter noden og arver hovedgrenens side', () => {
    const doc = sample();
    const next = apply(doc, addSibling(doc, 'r.0.0', { id: 's' }).command);
    expect(childrenOf(buildTree(next), 'r.0')).toEqual(['r.0.0', 's', 'r.0.1']);

    const side = assignSides(buildTree(doc)).get('r.1');
    const withBranch = apply(doc, addSibling(doc, 'r.1', { id: 'b2' }).command);
    expect(childrenOf(buildTree(withBranch), 'r')).toEqual(['r.0', 'r.1', 'b2', 'r.2']);
    expect(assignSides(buildTree(withBranch)).get('b2')).toBe(side);
  });

  it('addSibling på roden opretter et barn', () => {
    const doc = sample();
    const { command, nodeId } = addSibling(doc, 'r');
    expect(buildTree(apply(doc, command)).parent.get(nodeId)).toBe('r');
  });
});

describe('sletning', () => {
  it('sletter hele undertræet inklusive stilarter', () => {
    let doc = sample();
    doc = apply(doc, setBranchColor(doc, 'r.0.1.0', 'rose'));
    const next = apply(doc, deleteSubtree(doc, 'r.0'));
    expect(next.nodes.map((n) => n.id).sort()).toEqual(['r', 'r.1', 'r.2', 'r.2.0']);
    expect(next.edges.every((e) => !e.target.startsWith('r.0'))).toBe(true);
    expect(next.styles).toEqual({});
    expect(validateMindMap(next)).toEqual([]);
  });

  it('roden kan ikke slettes', () => {
    expect(deleteSubtree(sample(), 'r')).toBeNull();
  });

  it('undo genskaber dokumentet præcist', () => {
    let doc = sample();
    doc = apply(doc, setBranchColor(doc, 'r.0', 'teal'));
    const { doc: deleted, inverse } = (deleteSubtree(doc, 'r.0') as Command).apply(doc);
    expect(inverse.apply(deleted).doc).toEqual(doc);
  });
});

describe('flytning af undertræer', () => {
  it('flytter en node med børn til en ny forælder', () => {
    const doc = sample();
    const next = apply(doc, moveSubtree(doc, 'r.0.1', 'r.2'));
    const tree = buildTree(next);
    expect(childrenOf(tree, 'r.2')).toEqual(['r.2.0', 'r.0.1']);
    expect(childrenOf(tree, 'r.0.1')).toEqual(['r.0.1.0']);
    expect(childrenOf(tree, 'r.0')).toEqual(['r.0.0']);
    expect(validateMindMap(next)).toEqual([]);
  });

  it('afviser flytning ind i eget undertræ, af roden og til nuværende forælder', () => {
    const doc = sample();
    expect(canMoveSubtree(doc, 'r.0', 'r.0.1.0')).toBe(false);
    expect(canMoveSubtree(doc, 'r.0', 'r.0')).toBe(false);
    expect(canMoveSubtree(doc, 'r', 'r.1')).toBe(false);
    expect(moveSubtree(doc, 'r.0.0', 'r.0')).toBeNull();
    expect(moveSubtree(doc, 'r.0', 'r.0.1')).toBeNull();
  });

  it('opdaterer side når en node bliver eller ophører med at være hovedgren', () => {
    let doc = sample();
    doc = apply(doc, addChild(doc, 'r', { id: 'x' }).command);
    expect(doc.nodes.find((n) => n.id === 'x')?.data.side).toBeDefined();
    doc = apply(doc, moveSubtree(doc, 'x', 'r.1'));
    expect(doc.nodes.find((n) => n.id === 'x')?.data.side).toBeUndefined();
    doc = apply(doc, moveSubtree(doc, 'r.0.1', 'r'));
    expect(['left', 'right']).toContain(doc.nodes.find((n) => n.id === 'r.0.1')?.data.side);
  });

  it('flytning er fuldt fortrydelig', () => {
    const doc = sample();
    const { doc: moved, inverse } = (moveSubtree(doc, 'r.0', 'r.2.0') as Command).apply(doc);
    expect(toOutline(moved)).not.toEqual(toOutline(doc));
    expect(inverse.apply(moved).doc).toEqual(doc);
  });
});

describe('fold, tekst og farve', () => {
  it('toggleCollapse skifter og ignorerer blade', () => {
    const doc = sample();
    const folded = apply(doc, toggleCollapse(doc, 'r.0'));
    expect(folded.nodes.find((n) => n.id === 'r.0')?.data.collapsed).toBe(true);
    const unfolded = apply(folded, toggleCollapse(folded, 'r.0'));
    expect(unfolded).toEqual(doc);
    expect(toggleCollapse(doc, 'r.1')).toBeNull();
  });

  it('setTopicText normaliserer og returnerer null uden ændring', () => {
    const doc = sample();
    expect(normalizeText(' a \t b\nc ')).toBe('a b c');
    expect(setTopicText(doc, 'r.0', 'A')).toBeNull();
    expect(
      apply(doc, setTopicText(doc, 'r.0', ' Ny  tekst ')).nodes.find((n) => n.id === 'r.0')?.text,
    ).toBe('Ny tekst');
  });

  it('setBranchColor sætter, nulstiller og afviser ukendte farver og roden', () => {
    const doc = sample();
    const colored = apply(doc, setBranchColor(doc, 'r.0', 'plum'));
    expect(colored.styles['r.0']).toEqual({ color: 'plum' });
    expect(apply(colored, setBranchColor(colored, 'r.0', null)).styles).toEqual({});
    expect(setBranchColor(doc, 'r.0', 'neon')).toBeNull();
    expect(setBranchColor(doc, 'r', 'plum')).toBeNull();
  });
});

describe('indsæt outline', () => {
  it('indsætter undertræer under den valgte node', () => {
    const doc = sample();
    const result = insertOutline(doc, 'r.1', [o('X', o('X1')), o('Y')]);
    if (!result) throw new Error('forventede resultat');
    const next = apply(doc, result.command);
    const outline = toOutline(next);
    expect(outline.children[1]).toEqual(o('B', o('X', o('X1')), o('Y')));
    expect(result.nodeIds).toHaveLength(2);
  });
});

describe('undo/redo over en hel redigeringssession', () => {
  it('fortryder alle trin tilbage til start og gentager til slut', () => {
    const start = sample();
    let doc = start;
    let history = createHistory();
    const run = (command: Command | null) => {
      if (!command) throw new Error('mangler kommando');
      ({ doc, history } = execute(doc, history, command));
    };
    run(addChild(doc, 'r.1', { id: 'n1' }).command);
    run(setTopicText(doc, 'n1', 'Første'));
    run(addSibling(doc, 'n1', { id: 'n2' }).command);
    run(toggleCollapse(doc, 'r.0'));
    run(moveSubtree(doc, 'r.2', 'n2'));
    run(setBranchColor(doc, 'n2', 'ochre'));
    run(deleteSubtree(doc, 'r.0'));
    const end = doc;
    expect(validateMindMap(end)).toEqual([]);

    for (let step = undo(doc, history); step; step = undo(doc, history)) ({ doc, history } = step);
    expect(doc).toEqual(start);
    for (let step = redo(doc, history); step; step = redo(doc, history)) ({ doc, history } = step);
    expect(doc).toEqual(end);
  });
});
