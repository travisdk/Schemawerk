// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { BRANCH_EDGE, MINDMAP_TYPE_ID, ROOT_NODE, TOPIC_NODE } from './constants';
import type { OutlineNode } from './commands';

/** Bygger et dokument med forudsigelige id'er: rod "r", børn "r.0", "r.0.1" osv. */
export function docFromOutline(outline: OutlineNode): DiagramDocument {
  const nodes: DiagramNode[] = [{ id: 'r', type: ROOT_NODE, text: outline.text, data: {} }];
  const edges: DiagramEdge[] = [];
  const visit = (parentId: string, children: readonly OutlineNode[]) => {
    children.forEach((child, i) => {
      const id = `${parentId}.${i}`;
      nodes.push({ id, type: TOPIC_NODE, text: child.text, data: {} });
      edges.push({ id: `e:${id}`, type: BRANCH_EDGE, source: parentId, target: id, data: {} });
      visit(id, child.children);
    });
  };
  visit('r', outline.children);
  return createDocument({
    id: 'doc',
    diagramType: MINDMAP_TYPE_ID,
    title: outline.text,
    now: '2026-01-01T00:00:00.000Z',
    nodes,
    edges,
  });
}

export const o = (text: string, ...children: OutlineNode[]): OutlineNode => ({ text, children });

/** Lille deterministisk PRNG (mulberry32) til egenskabsbaserede tests. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = [
  'Idé',
  'Plan',
  'Mål',
  'Budget',
  'Marked',
  'Kunder',
  'Risiko',
  'Team',
  'Æbler',
  'Økonomi',
  'Åben dialog',
  'Lang overskrift der skal ombrydes over flere linjer',
  'C#',
  '- streg',
  '1. punkt',
  'x',
  'Supercalifragilisticexpialidocious',
  'Under & over <tag>',
];

export function randomOutline(
  random: () => number,
  maxDepth = 4,
  maxChildren = 5,
  depth = 0,
): OutlineNode {
  const text = WORDS[Math.floor(random() * WORDS.length)] ?? 'x';
  const count =
    depth >= maxDepth ? 0 : Math.floor(random() * (maxChildren + (depth === 0 ? 3 : 0)));
  const children: OutlineNode[] = [];
  for (let i = 0; i < count; i++)
    children.push(randomOutline(random, maxDepth, maxChildren - 1, depth + 1));
  return { text, children };
}
