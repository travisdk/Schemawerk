// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createId,
  insertNode,
  removeEdge,
  setNodeData,
  type Command,
  type DiagramDocument,
  type DiagramNode,
  type Point,
} from '@schemawerk/core';
import { TOPIC_NODE, type Side } from './constants';
import { buildTree } from './tree';
import { t } from './messages';

/**
 * Et frit emne hænger ikke i træet: det har ingen forælder og ligger på sin egen plads
 * (`data.x`, `data.y`, øverste venstre hjørne). Dets egne underemner følger med.
 */
export function isFree(node: DiagramNode | undefined): boolean {
  return node?.type === TOPIC_NODE && node.data.free === true;
}

export function freePosition(node: DiagramNode): Point {
  const { x, y } = node.data;
  return { x: typeof x === 'number' ? x : 0, y: typeof y === 'number' ? y : 0 };
}

export function freeTopicIds(doc: DiagramDocument): string[] {
  return doc.nodes.filter(isFree).map((n) => n.id);
}

const label = () => t('command.moveTopic');
const place = (id: string, p: Point): Command[] => [
  setNodeData(id, 'x', Math.round(p.x), label()),
  setNodeData(id, 'y', Math.round(p.y), label()),
];

/** Opretter et nyt frit emne på en plads. */
export function addFreeTopic(
  position: Point,
  text = '',
  id: string = createId('n'),
): { command: Command; nodeId: string } {
  const data = { free: true, x: Math.round(position.x), y: Math.round(position.y) };
  return {
    command: composite(t('command.newFree'), [insertNode({ id, type: TOPIC_NODE, text, data })]),
    nodeId: id,
  };
}

/** Flytter et frit emne. */
export function moveFreeTopic(doc: DiagramDocument, id: string, position: Point): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || !isFree(node)) return null;
  const from = freePosition(node);
  if (from.x === Math.round(position.x) && from.y === Math.round(position.y)) return null;
  return composite(label(), place(id, position));
}

/** Tager et emne med undertræ ud af træet og lægger det frit på en plads. */
export function detachToFree(doc: DiagramDocument, id: string, position: Point): Command | null {
  const tree = buildTree(doc);
  const edgeId = tree.incomingEdge.get(id);
  if (!edgeId || id === tree.rootId) return null;
  return composite(label(), [
    removeEdge(edgeId, label()),
    setNodeData(id, 'free', true, label()),
    setNodeData(id, 'side', undefined, label()),
    ...place(id, position),
  ]);
}

/** Flytter en hovedgren over på den anden side af roden. */
export function setBranchSide(doc: DiagramDocument, id: string, side: Side): Command | null {
  const tree = buildTree(doc);
  if (tree.parent.get(id) !== tree.rootId) return null;
  return setNodeData(id, 'side', side, label());
}
