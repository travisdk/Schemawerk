// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type ElementStyle,
} from '@schemawerk/core';
import { assignSides, buildTree, childrenOf, isCollapsed } from '../tree';
import {
  BRANCH_EDGE,
  MINDMAP_TYPE_ID,
  paletteColor,
  ROOT_NODE,
  TOPIC_NODE,
  type Side,
} from '../constants';
import { t } from '../messages';
import { normalizeText } from '../commands';

/**
 * Mind mapets indhold som et simpelt træ: tekst, børn, side (for hovedgrene), foldning og farve.
 * Alle mind map-formaterne går gennem denne model, så de kan sammenlignes og bevares ens.
 */

export interface TopicSpec {
  readonly text: string;
  readonly children: readonly TopicSpec[];
  /** Side for hovedgrene (børn af roden); null for resten. */
  readonly side: Side | null;
  readonly collapsed: boolean;
  /** Palet-id (fx "ocean"), eller null. */
  readonly color: string | null;
}

export interface MindMapSpec {
  readonly title: string;
  readonly root: TopicSpec;
}

/** Ud fra dokumentet: siderne er dem editoren viser (også når de ikke er gemt eksplicit). */
export function specOf(doc: DiagramDocument): MindMapSpec {
  const tree = buildTree(doc);
  const sides = assignSides(tree);
  const build = (id: string, depth: number): TopicSpec => {
    const node = tree.nodes.get(id);
    const style = doc.styles[id] as ElementStyle | undefined;
    const color = typeof style?.color === 'string' ? style.color : null;
    return {
      text: node?.text ?? '',
      children: childrenOf(tree, id).map((c) => build(c, depth + 1)),
      side: depth === 1 ? (sides.get(id) ?? null) : null,
      collapsed: isCollapsed(node),
      color: paletteColor(color) ? color : null,
    };
  };
  const root = build(tree.rootId, 0);
  return { title: doc.metadata.title, root };
}

/** Bygger et mind map-dokument af specen; ukendte farver og sider droppes stille (formaterne validerer selv). */
export function specToDocument(
  spec: MindMapSpec,
  options: { readonly id?: string } = {},
): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const styles: Record<string, ElementStyle> = {};
  const visit = (topic: TopicSpec, id: string, depth: number) => {
    const data: Record<string, unknown> = {};
    if (depth === 1 && topic.side) data.side = topic.side;
    if (topic.collapsed) data.collapsed = true;
    nodes.push({
      id,
      type: depth === 0 ? ROOT_NODE : TOPIC_NODE,
      text: topic.text,
      data: data as DiagramNode['data'],
    });
    if (topic.color && paletteColor(topic.color)) styles[id] = { color: topic.color };
    for (const child of topic.children) {
      const childId = createId('n');
      edges.push({ id: createId('e'), type: BRANCH_EDGE, source: id, target: childId, data: {} });
      visit(child, childId, depth + 1);
    }
  };
  const rootId = createId('n');
  visit(spec.root, rootId, 0);
  const doc = createDocument({
    id: options.id ?? createId('doc'),
    diagramType: MINDMAP_TYPE_ID,
    title: spec.title || spec.root.text || t('type.fallbackTitle'),
    nodes,
    edges,
  });
  return { ...doc, styles };
}

/** Teksten en node må have: én linje med normaliseret mellemrum. */
export const cleanText = (text: string): string => normalizeText(text);

/** Antal noder i specen (roden medregnet). */
export function countTopics(spec: TopicSpec): number {
  return 1 + spec.children.reduce((n, c) => n + countTopics(c), 0);
}

/** Specen som en tekst-træstruktur til sammenligning af eksport og import. */
export function describeSpec(spec: TopicSpec, depth = 0): string[] {
  const line = `${'  '.repeat(depth)}${spec.text}${spec.side ? ` [${spec.side}]` : ''}${spec.collapsed ? ' [folded]' : ''}${spec.color ? ` [${spec.color}]` : ''}`;
  return [line, ...spec.children.flatMap((c) => describeSpec(c, depth + 1))];
}

export type { DiagramDocument, DiagramNode };
