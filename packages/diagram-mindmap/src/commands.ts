// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createId,
  insertEdge,
  insertNode,
  removeEdge,
  removeNode,
  setNodeData,
  setNodeText,
  setStyle,
  type Command,
  type DiagramDocument,
  type DiagramEdge,
} from '@diagrammix/core';
import { BRANCH_EDGE, paletteColor, TOPIC_NODE, type Side } from './constants';
import {
  assignSides,
  buildTree,
  childrenOf,
  descendants,
  isAncestor,
  isCollapsed,
  lighterSide,
  type MindMapTree,
} from './tree';

export interface NewNodeOptions {
  readonly id?: string;
  readonly edgeId?: string;
  readonly text?: string;
}

export interface CreatedNode {
  readonly command: Command;
  readonly nodeId: string;
}

/** Normaliserer emnetekst: én linje uden overflødigt whitespace. */
export function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Indeks i doc.edges hvor et nyt sidste barn af parentId skal indsættes. */
function endOfChildrenIndex(doc: DiagramDocument, parentId: string): number {
  let last = -1;
  doc.edges.forEach((e, i) => {
    if (e.source === parentId && e.type === BRANCH_EDGE) last = i;
  });
  return last < 0 ? doc.edges.length : last + 1;
}

function expandIfCollapsed(tree: MindMapTree, id: string): Command[] {
  return isCollapsed(tree.nodes.get(id))
    ? [setNodeData(id, 'collapsed', undefined, 'Fold ud')]
    : [];
}

function newEdge(id: string, source: string, target: string): DiagramEdge {
  return { id, type: BRANCH_EDGE, source, target, data: {} };
}

export function addChild(
  doc: DiagramDocument,
  parentId: string,
  options: NewNodeOptions = {},
): CreatedNode {
  const tree = buildTree(doc);
  if (!tree.nodes.has(parentId)) throw new Error(`Ukendt node: ${parentId}`);
  const nodeId = options.id ?? createId('n');
  const edgeId = options.edgeId ?? createId('e');
  const data: Record<string, Side> = parentId === tree.rootId ? { side: lighterSide(tree) } : {};
  const command = composite('Nyt emne', [
    ...expandIfCollapsed(tree, parentId),
    insertNode({ id: nodeId, type: TOPIC_NODE, text: normalizeText(options.text ?? ''), data }),
    insertEdge(newEdge(edgeId, parentId, nodeId), endOfChildrenIndex(doc, parentId)),
  ]);
  return { command, nodeId };
}

/** Opretter en søskende lige efter noden. På roden oprettes et barn i stedet. */
export function addSibling(
  doc: DiagramDocument,
  nodeId: string,
  options: NewNodeOptions = {},
): CreatedNode {
  const tree = buildTree(doc);
  const parentId = tree.parent.get(nodeId);
  if (parentId === undefined) return addChild(doc, nodeId, options);
  const newId = options.id ?? createId('n');
  const edgeId = options.edgeId ?? createId('e');
  const incoming = tree.incomingEdge.get(nodeId);
  const index = doc.edges.findIndex((e) => e.id === incoming);
  const data: Record<string, Side> = {};
  if (parentId === tree.rootId) {
    const side = assignSides(tree).get(nodeId);
    if (side) data.side = side;
  }
  const command = composite('Nyt emne', [
    insertNode({ id: newId, type: TOPIC_NODE, text: normalizeText(options.text ?? ''), data }),
    insertEdge(newEdge(edgeId, parentId, newId), index + 1),
  ]);
  return { command, nodeId: newId };
}

/** Sletter en node med hele dens undertræ. Roden kan ikke slettes (returnerer null). */
export function deleteSubtree(doc: DiagramDocument, nodeId: string): Command | null {
  const tree = buildTree(doc);
  if (nodeId === tree.rootId || !tree.nodes.has(nodeId)) return null;
  const ids = [nodeId, ...descendants(tree, nodeId)];
  const commands: Command[] = [];
  for (const id of ids) {
    const edgeId = tree.incomingEdge.get(id);
    if (edgeId) commands.push(removeEdge(edgeId));
  }
  for (const id of ids) {
    if (doc.styles[id]) commands.push(setStyle(id, undefined));
    commands.push(removeNode(id));
  }
  return composite('Slet emne', commands);
}

export function canMoveSubtree(doc: DiagramDocument, nodeId: string, newParentId: string): boolean {
  const tree = buildTree(doc);
  return (
    nodeId !== tree.rootId &&
    tree.nodes.has(nodeId) &&
    tree.nodes.has(newParentId) &&
    nodeId !== newParentId &&
    !isAncestor(tree, nodeId, newParentId) &&
    tree.parent.get(nodeId) !== newParentId
  );
}

/** Flytter en node (med undertræ) til at blive sidste barn af en ny forælder. */
export function moveSubtree(
  doc: DiagramDocument,
  nodeId: string,
  newParentId: string,
): Command | null {
  if (!canMoveSubtree(doc, nodeId, newParentId)) return null;
  const tree = buildTree(doc);
  const edgeId = tree.incomingEdge.get(nodeId);
  if (!edgeId) return null;
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  const detach = removeEdge(edgeId, 'Flyt emne');
  const detached = detach.apply(doc).doc;
  const commands: Command[] = [detach, ...expandIfCollapsed(tree, newParentId)];
  commands.push(
    insertEdge(
      { ...edge, source: newParentId },
      endOfChildrenIndex(detached, newParentId),
      'Flyt emne',
    ),
  );
  if (newParentId === tree.rootId) {
    commands.push(setNodeData(nodeId, 'side', lighterSide(tree, nodeId), 'Flyt emne'));
  } else if (tree.nodes.get(nodeId)?.data.side !== undefined) {
    commands.push(setNodeData(nodeId, 'side', undefined, 'Flyt emne'));
  }
  return composite('Flyt emne', commands);
}

export function toggleCollapse(doc: DiagramDocument, nodeId: string): Command | null {
  const tree = buildTree(doc);
  if (childrenOf(tree, nodeId).length === 0) return null;
  const collapsed = isCollapsed(tree.nodes.get(nodeId));
  return setNodeData(
    nodeId,
    'collapsed',
    collapsed ? undefined : true,
    collapsed ? 'Fold ud' : 'Fold ind',
  );
}

export function setTopicText(doc: DiagramDocument, nodeId: string, text: string): Command | null {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) return null;
  const normalized = normalizeText(text);
  return normalized === node.text ? null : setNodeText(nodeId, normalized);
}

/** Sætter (eller nulstiller med null) farven for en gren fra og med noden. */
export function setBranchColor(
  doc: DiagramDocument,
  nodeId: string,
  colorId: string | null,
): Command | null {
  const tree = buildTree(doc);
  if (nodeId === tree.rootId || !tree.nodes.has(nodeId)) return null;
  if (colorId !== null && !paletteColor(colorId)) return null;
  const current = doc.styles[nodeId];
  if ((current?.color ?? null) === colorId) return null;
  const { color: _old, ...rest } = current ?? {};
  const style = colorId === null ? rest : { ...rest, color: colorId };
  return setStyle(nodeId, style, 'Skift farve');
}

export interface OutlineNode {
  readonly text: string;
  readonly children: readonly OutlineNode[];
}

/** Indsætter en række undertræer som sidste børn af parentId (bruges ved indsæt). */
export function insertOutline(
  doc: DiagramDocument,
  parentId: string,
  outline: readonly OutlineNode[],
): { command: Command; nodeIds: string[] } | null {
  if (outline.length === 0) return null;
  let current = doc;
  const commands: Command[] = [];
  const topIds: string[] = [];
  const add = (parent: string, item: OutlineNode, top: boolean) => {
    const created = addChild(current, parent, { text: item.text });
    current = created.command.apply(current).doc;
    commands.push(created.command);
    if (top) topIds.push(created.nodeId);
    for (const child of item.children) add(created.nodeId, child, false);
  };
  for (const item of outline) add(parentId, item, true);
  return { command: composite('Indsæt emner', commands), nodeIds: topIds };
}
