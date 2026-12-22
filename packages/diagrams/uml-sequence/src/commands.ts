// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createId,
  insertEdge,
  removeEdge,
  setStyle,
  insertNode,
  setEdgeData,
  setEdgeType,
  setNodeText,
  type Command,
  type DiagramDocument,
} from '@schemawerk/core';
import { reorderNode } from '@schemawerk/diagram-common';
import { ACTIVATIONS_KEY, MESSAGES, PARTICIPANT_NODE, REF_EDGE, SYNC_MESSAGE } from './constants';
import { moveMessage } from './fragments';
import { layoutSequenceDiagram } from './layout';
import { activates, canActivate, isParticipant } from './structure';
import { t } from './messages';

export function nextParticipantName(doc: DiagramDocument, base = t('default.participant')): string {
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
    options.text ??
    nextParticipantName(
      doc,
      type === PARTICIPANT_NODE ? t('default.participant') : t('default.actor'),
    );
  return {
    command: insertNode(
      { id: nodeId, type, text, data: {} },
      options.index,
      t('command.newParticipant'),
    ),
    nodeId,
  };
}

/** Tilføjer en besked som den seneste (eller lige efter `after`). Beskeder til sig selv er tilladt. */
export function addMessage(
  doc: DiagramDocument,
  sourceId: string,
  targetId: string,
  kind: string,
  options: {
    readonly id?: string;
    readonly label?: string;
    readonly after?: string | null;
    /** Rammegren (fragment eller else) beskeden skal ligge i. */
    readonly container?: string | null;
  } = {},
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
        data: {
          ...(options.label ? { label: options.label } : {}),
          ...(options.container ? { in: options.container } : {}),
        },
      },
      afterIndex >= 0 ? afterIndex + 1 : undefined,
      t('command.newMessage'),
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
  return reorderParticipant(doc, id, index);
}

/**
 * Flytter en deltager til en plads blandt deltagerne. Dokumentet kan også
 * indeholde rammer som noder, så pladsen oversættes til et dokumentindeks.
 */
export function reorderParticipant(
  doc: DiagramDocument,
  id: string,
  index: number,
): Command | null {
  const participants = doc.nodes.filter(isParticipant);
  const from = participants.findIndex((n) => n.id === id);
  const to = Math.max(0, Math.min(index, participants.length - 1));
  const target = participants[to];
  if (from < 0 || from === to || !target) return null;
  const docIndex = doc.nodes.findIndex((n) => n.id === target.id);
  return reorderNode(doc, id, docIndex, t('command.moveParticipant'));
}

export function shiftParticipant(doc: DiagramDocument, id: string, delta: -1 | 1): Command | null {
  const index = doc.nodes.filter(isParticipant).findIndex((n) => n.id === id);
  return index < 0 ? null : reorderParticipant(doc, id, index + delta);
}

/** Flytter en besked en plads tidligere (-1) eller senere (+1), også ind og ud af rammer. */
export function shiftMessage(doc: DiagramDocument, id: string, delta: -1 | 1): Command | null {
  return moveMessage(doc, id, delta);
}

export function changeMessageKind(doc: DiagramDocument, id: string, kind: string): Command | null {
  const edge = doc.edges.find((e) => e.id === id);
  if (!edge || edge.type === kind || !MESSAGES[kind]) return null;
  return setEdgeType(id, kind, t('command.changeMessageType'));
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
    : setEdgeData(id, 'label', wanted || undefined, t('command.editMessage'));
}

/**
 * Ny ref-ramme (reference til et andet forløb) hen over deltagerne fra
 * `from` til `to`, lige efter `after` (eller sidst) og i rammegrenen `container`.
 */
export function addRef(
  doc: DiagramDocument,
  from: string,
  to: string,
  options: {
    readonly id?: string;
    readonly label?: string;
    readonly after?: string | null;
    readonly container?: string | null;
  } = {},
): { command: Command; edgeId: string } | null {
  const ids = new Set(doc.nodes.filter(isParticipant).map((n) => n.id));
  if (!ids.has(from) || !ids.has(to)) return null;
  const edgeId = options.id ?? createId('e');
  const afterIndex = options.after ? doc.edges.findIndex((e) => e.id === options.after) : -1;
  return {
    command: insertEdge(
      {
        id: edgeId,
        type: REF_EDGE,
        source: from,
        target: to,
        data: {
          ...(options.label ? { label: options.label } : {}),
          ...(options.container ? { in: options.container } : {}),
        },
      },
      afterIndex >= 0 ? afterIndex + 1 : undefined,
      t('command.newRef'),
    ),
    edgeId,
  };
}

/** Tekst fra ref-formularen: JSON med navn og dækkede deltagere (eller ren tekst = navnet). */
export interface RefForm {
  readonly label: string;
  readonly from?: string;
  readonly to?: string;
}

export function encodeRefForm(form: RefForm): string {
  return JSON.stringify(form);
}

/** Sætter en ref-rammes navn og (valgfrit) hvilke deltagere den dækker. */
export function setRefText(doc: DiagramDocument, id: string, text: string): Command | null {
  const index = doc.edges.findIndex((e) => e.id === id && e.type === REF_EDGE);
  const edge = doc.edges[index];
  if (!edge) return null;
  let form: RefForm = { label: text };
  try {
    const parsed = JSON.parse(text) as Partial<RefForm>;
    if (parsed && typeof parsed === 'object' && typeof parsed.label === 'string')
      form = {
        label: parsed.label,
        ...(typeof parsed.from === 'string' ? { from: parsed.from } : {}),
        ...(typeof parsed.to === 'string' ? { to: parsed.to } : {}),
      };
  } catch {
    // ren tekst
  }
  const participants = doc.nodes.filter(isParticipant).map((n) => n.id);
  const known = (p: string | undefined) => (p && participants.includes(p) ? p : undefined);
  // Dækningen gemmes fra venstre mod højre.
  const ends = [known(form.from) ?? edge.source, known(form.to) ?? edge.target].sort(
    (a, b) => participants.indexOf(a) - participants.indexOf(b),
  );
  const [source, target] = ends as [string, string];
  const label = form.label.replace(/\s+/g, ' ').trim();
  const current = typeof edge.data.label === 'string' ? edge.data.label : '';
  const commands: Command[] = [];
  if (source !== edge.source || target !== edge.target) {
    commands.push(
      removeEdge(id, t('command.editRef')),
      insertEdge({ ...edge, source, target }, index, t('command.editRef')),
    );
  }
  if (label !== current)
    commands.push(setEdgeData(id, 'label', label || undefined, t('command.editRef')));
  return commands.length > 0 ? composite(t('command.editRef'), commands) : null;
}

/** Slår aktiveringsbjælken for en besked til eller fra (standarden gemmes ikke). */
export function setMessageActivation(
  doc: DiagramDocument,
  id: string,
  on: boolean,
): Command | null {
  const edge = doc.edges.find((e) => e.id === id);
  if (!edge || !canActivate(edge) || activates(edge) === on) return null;
  const standard = edge.type === SYNC_MESSAGE;
  return setEdgeData(
    id,
    'activate',
    on === standard ? undefined : on,
    on ? t('command.activationOn') : t('command.activationOff'),
  );
}

/** Slår aktiveringsbjælker til eller fra for hele diagrammet. */
export function setActivationsShown(doc: DiagramDocument, shown: boolean): Command | null {
  const current = doc.styles['@document'] ?? {};
  const off = current[ACTIVATIONS_KEY] === 'off';
  if (off === !shown) return null;
  const { [ACTIVATIONS_KEY]: _previous, ...rest } = current;
  return setStyle(
    '@document',
    shown ? rest : { ...rest, [ACTIVATIONS_KEY]: 'off' },
    shown ? t('command.showActivations') : t('command.hideActivations'),
  );
}
