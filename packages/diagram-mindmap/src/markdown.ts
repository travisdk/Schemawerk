// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { normalizeText, type OutlineNode } from './commands';
import { BRANCH_EDGE, MINDMAP_TYPE_ID, ROOT_NODE, TOPIC_NODE } from './constants';
import { buildTree, childrenOf } from './tree';
import { decorDataOf, decorEmojis, splitLeadingEmojis, withEmojis } from './formats/emoji-decor';
import { t } from './messages';

export type { OutlineNode };

/**
 * Eksporterer et mind map som Markdown-outline: roden som overskrift og
 * resten som en indrykket punktliste med to mellemrum pr. niveau.
 */
export function toMarkdownOutline(doc: DiagramDocument): string {
  const tree = buildTree(doc);
  const label = (id: string) => {
    const node = tree.nodes.get(id);
    return withEmojis(node?.text ?? '', decorEmojis(node));
  };
  const lines = [`# ${label(tree.rootId)}`.trimEnd()];
  const visit = (id: string, level: number) => {
    for (const child of childrenOf(tree, id)) {
      lines.push(`${'  '.repeat(level)}- ${label(child)}`.trimEnd());
      visit(child, level + 1);
    }
  };
  visit(tree.rootId, 0);
  return `${lines.join('\n')}\n`;
}

const HEADING = /^(#{1,6})(?:[ \t]+(.*))?$/;
const LIST_ITEM = /^(?:[-*+]|\d+[.)])(?:[ \t]+(.*))?$/;

interface MutableOutline {
  text: string;
  children: MutableOutline[];
}

function indentWidth(raw: string): number {
  let width = 0;
  for (const ch of raw) {
    if (ch === ' ') width += 1;
    else if (ch === '\t') width += 4;
    else break;
  }
  return width;
}

/**
 * Læser en indrykket liste (punkter, nummererede punkter, overskrifter eller
 * blot indrykkede linjer) til en træstruktur. Returnerer topniveauets elementer.
 */
export function parseOutline(markdown: string): OutlineNode[] {
  const top: MutableOutline[] = [];
  const headings: { level: number; node: MutableOutline }[] = [];
  let listStack: { indent: number; node: MutableOutline }[] = [];
  const addTo = (parent: MutableOutline | undefined, node: MutableOutline) => {
    if (parent) parent.children.push(node);
    else top.push(node);
  };

  for (const rawLine of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (rawLine.trim() === '') continue;
    const indent = indentWidth(rawLine);
    const line = rawLine.trim();
    const heading = indent < 4 ? HEADING.exec(line) : null;
    if (heading) {
      const level = (heading[1] ?? '#').length;
      const node: MutableOutline = { text: normalizeText(heading[2] ?? ''), children: [] };
      while (headings.length > 0 && (headings[headings.length - 1]?.level ?? 0) >= level)
        headings.pop();
      addTo(headings[headings.length - 1]?.node, node);
      headings.push({ level, node });
      listStack = [];
      continue;
    }
    const item = LIST_ITEM.exec(line);
    const text = normalizeText(item ? (item[1] ?? '') : line);
    const node: MutableOutline = { text, children: [] };
    // Et nyt niveau kræver mindst to mellemrums ekstra indrykning (som i Markdown).
    while (listStack.length > 0 && (listStack[listStack.length - 1]?.indent ?? 0) + 1 >= indent) {
      listStack.pop();
    }
    const parent = listStack[listStack.length - 1]?.node ?? headings[headings.length - 1]?.node;
    addTo(parent, node);
    listStack.push({ indent, node });
  }
  return top;
}

/**
 * Bygger et mind map fra en Markdown-outline. Har outlinen ét topniveau-element
 * (typisk "# Titel"), bliver det roden; ellers samles elementerne under en ny rod.
 */
export function fromMarkdownOutline(
  markdown: string,
  options: { readonly fallbackTitle?: string; readonly id?: string } = {},
): DiagramDocument {
  const outline = parseOutline(markdown);
  const root: OutlineNode =
    outline.length === 1 && outline[0]
      ? outline[0]
      : { text: options.fallbackTitle ?? t('type.fallbackTitle'), children: outline };
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const rootId = createId('n');
  const rootSplit = splitLeadingEmojis(root.text);
  nodes.push({ id: rootId, type: ROOT_NODE, text: rootSplit.text, data: decorDataOf(rootSplit) });
  const visit = (parentId: string, children: readonly OutlineNode[]) => {
    for (const child of children) {
      const id = createId('n');
      const split = splitLeadingEmojis(child.text);
      nodes.push({ id, type: TOPIC_NODE, text: split.text, data: decorDataOf(split) });
      edges.push({ id: createId('e'), type: BRANCH_EDGE, source: parentId, target: id, data: {} });
      visit(id, child.children);
    }
  };
  visit(rootId, root.children);
  return createDocument({
    id: options.id ?? createId('doc'),
    diagramType: MINDMAP_TYPE_ID,
    title: rootSplit.text || t('type.fallbackTitle'),
    nodes,
    edges,
  });
}

/** Træet som outline (rod inkluderet) – praktisk til sammenligning i tests. */
export function toOutline(doc: DiagramDocument): OutlineNode {
  const tree = buildTree(doc);
  const build = (id: string): OutlineNode => ({
    text: tree.nodes.get(id)?.text ?? '',
    children: childrenOf(tree, id).map(build),
  });
  return build(tree.rootId);
}
