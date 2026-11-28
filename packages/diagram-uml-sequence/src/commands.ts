import {
  createId,
  insertEdge,
  insertNode,
  setEdgeData,
  setEdgeType,
  setNodeText,
  type Command,
  type DiagramDocument,
} from '@diagrammix/core';
import { reorderEdge, reorderNode } from '@diagrammix/uml-common';
import { MESSAGES, PARTICIPANT_NODE } from './constants';
import { isParticipant, layoutSequenceDiagram } from './layout';

export function nextParticipantName(doc: DiagramDocument, base = 'Deltager'): string {
  const names = new Set(doc.nodes.map((n) => n.text));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** Indsætter en deltager på en plads i rækken (standard: sidst). */
export function addParticipant(
  doc: DiagramDocument,
  type: string = PARTICIPANT_NODE,
  options: { readonly id?: string; readonly text?: string; readonly index?: number } = {},
): { command: Command; nodeId: string } {
  const nodeId = options.id ?? createId('n');
  const text =
    options.text ?? nextParticipantName(doc, type === PARTICIPANT_NODE ? 'Deltager' : 'Aktør');
  return {
    command: insertNode({ id: nodeId, type, text, data: {} }, options.index, 'Ny deltager'),
    nodeId,
  };
}

/** Tilføjer en besked som den seneste (eller lige efter `after`). Beskeder til sig selv er tilladt. */
export function addMessage(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  kind: string,
  options: { readonly id?: string; readonly label?: string; readonly after?: string | null } = {},
): { command: Command; edgeId: string } | null {
  const ids = new Set(doc.nodes.filter(isParticipant).map((n) => n.id));
  if (!ids.has(sourceId) || !ids.has(targetId) || !MESSAGES[kind]) return null;
  const edgeId = options.id ?? createId('e');
  const afterIndex = options.after ? doc.edges.findIndex((e) => e.id === options.after) : -1;
  return {
    command: insertEdge(
      {
        id: edgeId,
        type: kind,
        source: sourceId,
        target: targetId,
        data: options.label ? { label: options.label } : {},
      },
      afterIndex >= 0 ? afterIndex + 1 : undefined,
      'Ny besked',
    ),
    edgeId,
  };
}

/** Flytter en deltager til den plads i rækken som et midtpunkt (x) svarer til. */
export function moveParticipantTo(
  doc: DiagramDocument,
  id: string,
  centerX: number,
): Command | null {
  const layout = layoutSequenceDiagram(doc);
  const others = doc.nodes.filter((n) => isParticipant(n) && n.id !== id);
  const index = others.filter((n) => {
    const r = layout.nodes.get(n.id);
    return r ? r.x + r.width / 2 < centerX : false;
  }).length;
  // Indekset gælder blandt deltagerne; dokumentet indeholder kun deltagere som noder.
  return reorderNode(doc, id, index, 'Flyt deltager');
}

export function shiftParticipant(doc: DiagramDocument, id: string, delta: -1 | 1): Command | null {
  const index = doc.nodes.findIndex((n) => n.id === id);
  return index < 0 ? null : reorderNode(doc, id, index + delta, 'Flyt deltager');
}

/** Flytter en besked en plads tidligere (-1) eller senere (+1). */
export function shiftMessage(doc: DiagramDocument, id: string, delta: -1 | 1): Command | null {
  const index = doc.edges.findIndex((e) => e.id === id);
  return index < 0 ? null : reorderEdge(doc, id, index + delta, delta < 0 ? 'Tidligere' : 'Senere');
}

export function changeMessageKind(doc: DiagramDocument, id: string, kind: string): Command | null {
  const edge = doc.edges.find((e) => e.id === id);
  if (!edge || edge.type === kind || !MESSAGES[kind]) return null;
  return setEdgeType(id, kind, 'Skift beskedtype');
}

export function renameParticipant(doc: DiagramDocument, id: string, text: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  const name = text.replace(/\s+/g, ' ').trim();
  return node && name && name !== node.text ? setNodeText(id, name) : null;
}

/** Sætter beskedens tekst. Den kommer som JSON fra relationsformularen eller som ren tekst. */
export function setMessageLabel(doc: DiagramDocument, id: string, text: string): Command | null {
  const edge = doc.edges.find((e) => e.id === id);
  if (!edge) return null;
  let label = text;
  try {
    const parsed = JSON.parse(text) as { label?: unknown };
    if (typeof parsed.label === 'string') label = parsed.label;
  } catch {
    // ren tekst
  }
  const wanted = label.replace(/\s+/g, ' ').trim();
  const current = typeof edge.data.label === 'string' ? edge.data.label : '';
  return wanted === current
    ? null
    : setEdgeData(id, 'label', wanted || undefined, 'Redigér besked');
}
