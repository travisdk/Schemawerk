// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createId,
  insertEdge,
  patchNodes,
  removeEdge,
  removeNode,
  setEdgeData,
  setNodeData,
  setNodeText,
  type Command,
  type DiagramDocument,
  type JsonValue,
  type Point,
} from '@schemawerk/core';
import { addFreeNode, deleteElement, exactPoint, moveNodeTo } from '@schemawerk/diagram-common';
import type { ShapeId } from '@schemawerk/shapes';
import { ICON_DEFAULT, ICON_NODE, LINE_EDGE, POINT_NODE, SHAPE_NODE } from './constants';
import { isFree } from './groups';
import { t } from './messages';
import { isPoint, isShape, nodeById } from './model';

export function addShape(shape: ShapeId, text: string, position: Point, id?: string) {
  return addFreeNode({ ...(id ? { id } : {}), type: SHAPE_NODE, text, position, data: { shape } });
}

/** En tekstboks uden ramme er en figur af slaget «text». */
export const addTextBox = (text: string, position: Point, id?: string) =>
  addShape('text', text, position, id);

export function addIcon(icon: string, position: Point, size = ICON_DEFAULT, id?: string) {
  return addFreeNode({
    ...(id ? { id } : {}),
    type: ICON_NODE,
    text: '',
    position,
    data: { icon, width: size, height: size },
  });
}

/** Et frit linjeende: et usynligt punkt, som linjen er forbundet til og som kan trækkes. */
export function addPoint(position: Point, id?: string) {
  return addFreeNode({ ...(id ? { id } : {}), type: POINT_NODE, text: '', position });
}

export interface LineEnd {
  /** Figuren eller ikonet linjen er forbundet til; udeladt: enden er fri i `at`. */
  readonly node?: string;
  readonly at?: Point;
  /** Fast punkt på kanten (0–1 langs omridset); udeladt: der hvor linjen møder figuren. */
  readonly anchor?: number;
}

/** En linje mellem to ender, hver forbundet til en figur eller fri. Frie ender oprettes som punkter. */
export function addLine(
  doc: DiagramDocument,
  from: LineEnd,
  to: LineEnd,
  data: Readonly<Record<string, JsonValue>> = {},
  id?: string,
): { command: Command; edgeId: string } | null {
  const commands: Command[] = [];
  const ends = [from, to].map((end, i) => {
    if (end.node) return nodeById(doc, end.node) ? end.node : null;
    if (!end.at) return null;
    // Med et givet linje-id får de frie ender faste id'er (eksempler og tests er så ens fra gang til gang).
    const point = addPoint(end.at, id ? `${id}:${i === 0 ? 'source' : 'target'}` : createId('p'));
    commands.push(point.command);
    return point.nodeId;
  });
  const [source, target] = ends;
  if (!source || !target || source === target) return null;
  const edgeId = id ?? createId('e');
  const extra: Record<string, JsonValue> = { ...data };
  if (from.anchor !== undefined) extra.sourceAt = from.anchor;
  if (to.anchor !== undefined) extra.targetAt = to.anchor;
  commands.push(
    insertEdge(
      { id: edgeId, type: LINE_EDGE, source, target, data: extra },
      undefined,
      t('command.newLine'),
    ),
  );
  return { command: composite(t('command.newLine'), commands), edgeId };
}

/** Sætter et felt på en linje (slags, ender, streg, tekst, knækpunkter …). */
export function setLineData(
  doc: DiagramDocument,
  edgeId: string,
  key: string,
  value: JsonValue | undefined,
  label = t('command.setLine'),
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge || JSON.stringify(edge.data[key]) === JSON.stringify(value)) return null;
  return setEdgeData(edgeId, key, value, label);
}

/** Flytter en frit stående ende (et punkt) til et nyt sted. */
export const movePoint = (doc: DiagramDocument, id: string, to: Point): Command | null => {
  const node = nodeById(doc, id);
  return node && isPoint(node) ? moveNodeTo(doc, id, exactPoint(to)) : null;
};

/** Sætter en enkelt ende fri eller forbinder den til en figur. */
export function reconnect(
  doc: DiagramDocument,
  edgeId: string,
  end: 'source' | 'target',
  to: LineEnd,
): Command | null {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return null;
  const commands: Command[] = [];
  let node = to.node;
  if (!node && to.at) {
    const point = addPoint(to.at, createId('p'));
    commands.push(point.command);
    node = point.nodeId;
  }
  if (!node || node === edge[end === 'source' ? 'target' : 'source']) return null;
  const rest = { ...edge, [end]: node };
  commands.push(
    removeEdge(edgeId),
    insertEdge(rest, doc.edges.indexOf(edge), t('command.setLine')),
  );
  const old = nodeById(doc, edge[end]);
  if (
    old &&
    isPoint(old) &&
    !doc.edges.some((e) => e.id !== edgeId && (e.source === old.id || e.target === old.id))
  )
    commands.push(removeNode(old.id));
  return composite(t('command.setLine'), commands);
}

export function setShapeKind(doc: DiagramDocument, id: string, shape: ShapeId): Command | null {
  const node = nodeById(doc, id);
  if (!node || !isShape(node) || node.data.shape === shape) return null;
  return patchNodes(new Map([[id, { shape }]]), t('command.setShape'));
}

export function setText(doc: DiagramDocument, id: string, text: string): Command | null {
  const node = nodeById(doc, id);
  return node && isShape(node) && text !== node.text ? setNodeText(id, text) : null;
}

export function setIcon(doc: DiagramDocument, id: string, ref: string | null): Command | null {
  const node = nodeById(doc, id);
  if (!node || (node.data.icon ?? null) === ref) return null;
  return setNodeData(id, 'icon', ref ?? undefined, t('command.icon'));
}

/** Sletter elementer (noder med deres linjer, og linjer); låste elementer røres ikke. */
export function removeElements(doc: DiagramDocument, ids: readonly string[]): Command | null {
  const removable = ids.filter((id) => isFree(doc, id));
  const commands: Command[] = [];
  let current = doc;
  for (const id of removable) {
    if (!current.nodes.some((n) => n.id === id) && !current.edges.some((e) => e.id === id))
      continue;
    const command = deleteElement(current, id);
    if (!command) continue;
    commands.push(command);
    current = command.apply(current).doc;
  }
  // Frie punkter uden linjer er ikke længere nødvendige.
  const orphans = current.nodes.filter(
    (n) => isPoint(n) && !current.edges.some((e) => e.source === n.id || e.target === n.id),
  );
  for (const point of orphans) commands.push(removeNode(point.id));
  return commands.length > 0 ? composite(t('command.delete'), commands) : null;
}

/** Flytter elementer; låste står stille, og frie ender følger med. */
export function moveElements(
  doc: DiagramDocument,
  moves: ReadonlyMap<string, Point>,
): Command | null {
  const commands = [...moves].flatMap(([id, to]) =>
    isFree(doc, id) ? (moveNodeTo(doc, id, to) ?? []) : [],
  );
  return commands.length > 0 ? composite(t('command.move'), commands) : null;
}
