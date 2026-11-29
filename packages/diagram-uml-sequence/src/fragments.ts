// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createId,
  insertNode,
  removeNode,
  setEdgeData,
  setNodeData,
  setNodeText,
  setStyle,
  type Command,
  type DiagramDocument,
} from '@schemawerk/core';
import { deleteElement, reorderEdge } from '@schemawerk/uml-common';
import { ELSE_NODE, FRAGMENT_NODE, FRAGMENT_OPERATORS } from './constants';
import {
  callReplies,
  containerChain,
  containerChildren,
  operatorOf,
  sequenceStructure,
  type SequenceStructure,
} from './structure';
import { t } from './messages';

const removeWithStyle = (doc: DiagramDocument, id: string): Command[] => [
  ...(doc.styles[id] ? [setStyle(id, undefined)] : []),
  removeNode(id),
];

/** Flytter de direkte medlemmer (beskeder og fragmenter) af en beholder til en anden. */
function moveMembers(doc: DiagramDocument, from: string, to: string | null): Command[] {
  const value = to ?? undefined;
  return [
    ...doc.edges.filter((e) => e.data.in === from).map((e) => setEdgeData(e.id, 'in', value)),
    ...doc.nodes
      .filter((n) => n.type === FRAGMENT_NODE && n.data.in === from)
      .map((n) => setNodeData(n.id, 'in', value)),
  ];
}

/** Rækkefølgen [første, sidste] for en synkron besked og dens svar, hvis svaret findes. */
function callRange(s: SequenceStructure, row: number): [number, number] {
  return [row, callReplies(s.messages).get(row) ?? row];
}

/** Kan rækkerne [first, last] rammes ind i beholderen uden at skære andre rammer over? */
function wrappable(s: SequenceStructure, container: string | null, first: number, last: number) {
  for (let row = first; row <= last; row++) {
    const m = s.messages[row];
    if (!m) return false;
    const chain = containerChain(s, s.containerOf.get(m.id) ?? null);
    if (container !== null && !chain.includes(container)) return false;
  }
  for (const f of s.fragments) {
    const rows = s.fragmentRows.get(f.id) ?? [];
    const inside = rows.filter((r) => r >= first && r <= last).length;
    if (inside === 0) continue;
    const parent = s.parentOf.get(f.id) ?? null;
    const below = containerChain(s, parent).includes(container ?? '') || container === null;
    if (below && inside !== rows.length) return false;
  }
  return true;
}

/**
 * Rammer en besked ind i et nyt fragment. Er beskeden et synkront kald med
 * et svar i samme gren, kommer hele kaldet (til og med svaret) med.
 */
export function wrapInFragment(
  doc: DiagramDocument,
  messageId: string,
  operator: string,
  options: { readonly id?: string } = {},
): { command: Command; fragmentId: string } | null {
  const s = sequenceStructure(doc);
  const row = s.rowOf.get(messageId);
  if (row === undefined || !FRAGMENT_OPERATORS[operator]) return null;
  const container = s.containerOf.get(messageId) ?? null;
  let [first, last] = callRange(s, row);
  if (!wrappable(s, container, first, last)) [first, last] = [row, row];
  const fragmentId = options.id ?? createId('n');
  const members = containerChildren(s, container).filter((k) => k.first >= first && k.last <= last);
  const commands: Command[] = [
    insertNode(
      {
        id: fragmentId,
        type: FRAGMENT_NODE,
        text: '',
        data: container ? { operator, in: container } : { operator },
      },
      undefined,
      t('command.newFrame'),
    ),
    ...members.map((k) =>
      k.kind === 'message'
        ? setEdgeData(k.id, 'in', fragmentId)
        : setNodeData(k.id, 'in', fragmentId),
    ),
  ];
  return { command: composite(t('command.newFrame'), commands), fragmentId };
}

/** Kan beskedens gren deles med en ny else-gren, der starter ved beskeden? */
export function canAddElse(doc: DiagramDocument, messageId: string): boolean {
  return addElse(doc, messageId) !== null;
}

/** Deler beskedens gren: beskeden og alt efter den i grenen flyttes til en ny else-gren. */
export function addElse(
  doc: DiagramDocument,
  messageId: string,
  options: { readonly id?: string; readonly guard?: string } = {},
): { command: Command; elseId: string } | null {
  const s = sequenceStructure(doc);
  const container = s.containerOf.get(messageId) ?? null;
  const row = s.rowOf.get(messageId);
  if (container === null || row === undefined) return null;
  const fragment = s.nodeById.get(s.fragmentOf.get(container) ?? '');
  if (!fragment || !FRAGMENT_OPERATORS[operatorOf(fragment)]?.branches) return null;
  const kids = containerChildren(s, container);
  if ((kids[0]?.first ?? row) >= row) return null;
  const elseId = options.id ?? createId('n');
  const index = doc.nodes.findIndex((n) => n.id === container);
  const moved = kids.filter((k) => k.first >= row);
  return {
    command: composite(t('command.newElse'), [
      insertNode(
        { id: elseId, type: ELSE_NODE, text: options.guard ?? '', data: { fragment: fragment.id } },
        index + 1,
        t('command.newElse'),
      ),
      ...moved.map((k) =>
        k.kind === 'message' ? setEdgeData(k.id, 'in', elseId) : setNodeData(k.id, 'in', elseId),
      ),
    ]),
    elseId,
  };
}

export function setFragmentOperator(
  doc: DiagramDocument,
  fragmentId: string,
  operator: string,
): Command | null {
  const s = sequenceStructure(doc);
  const fragment = s.nodeById.get(fragmentId);
  const wanted = FRAGMENT_OPERATORS[operator];
  if (!fragment || fragment.type !== FRAGMENT_NODE || !wanted) return null;
  if (operatorOf(fragment) === operator) return null;
  // En ramme med flere grene kan kun blive til en anden type med grene.
  if ((s.operands.get(fragmentId)?.length ?? 1) > 1 && !wanted.branches) return null;
  return setNodeData(fragmentId, 'operator', operator, t('command.changeFrameType'));
}

/** Sætter en grens betingelse; klammer om teksten fjernes ([x > 0] → x > 0). */
export function setGuard(doc: DiagramDocument, id: string, text: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node || (node.type !== FRAGMENT_NODE && node.type !== ELSE_NODE)) return null;
  let guard = text.replace(/\s+/g, ' ').trim();
  if (guard.startsWith('[') && guard.endsWith(']')) guard = guard.slice(1, -1).trim();
  return guard === node.text ? null : setNodeText(id, guard, t('command.editCondition'));
}

/** Fjerner en ramme; indholdet bliver liggende i den omgivende gren. */
export function removeFragment(doc: DiagramDocument, fragmentId: string): Command | null {
  const s = sequenceStructure(doc);
  const fragment = doc.nodes.find((n) => n.id === fragmentId && n.type === FRAGMENT_NODE);
  if (!fragment) return null;
  const parent = s.parentOf.get(fragmentId) ?? null;
  const operands = s.operands.get(fragmentId) ?? [fragmentId];
  return composite(t('command.removeFrame'), [
    ...operands.flatMap((o) => moveMembers(doc, o, parent)),
    ...operands.flatMap((o) => removeWithStyle(doc, o)),
  ]);
}

/** Fjerner en else-gren; dens indhold lægges sidst i grenen før. */
export function removeElse(doc: DiagramDocument, elseId: string): Command | null {
  const s = sequenceStructure(doc);
  const owner = s.fragmentOf.get(elseId);
  const operands = owner ? (s.operands.get(owner) ?? []) : [];
  const previous = operands[operands.indexOf(elseId) - 1];
  if (!doc.nodes.some((n) => n.id === elseId && n.type === ELSE_NODE)) return null;
  return composite(t('command.removeElse'), [
    ...(previous ? moveMembers(doc, elseId, previous) : []),
    ...removeWithStyle(doc, elseId),
  ]);
}

/**
 * Rydder op efter sletning og flytning: tomme rammer og grene fjernes, og er
 * en rammes første gren blevet tom, rykker den næste gren op i stedet.
 */
export function cleanupFragments(doc: DiagramDocument): Command[] {
  const s = sequenceStructure(doc);
  const commands: Command[] = [];
  for (const f of s.fragments) {
    const operands = s.operands.get(f.id) ?? [f.id];
    const filled = operands.filter((o) => (s.containerRows.get(o)?.length ?? 0) > 0);
    if (filled.length === 0) {
      operands.forEach((o) => commands.push(...removeWithStyle(doc, o)));
      continue;
    }
    for (const o of operands.slice(1)) {
      if (!filled.includes(o)) commands.push(...removeWithStyle(doc, o));
    }
    const promoted = filled[0];
    if (promoted && promoted !== f.id) {
      const node = s.nodeById.get(promoted);
      commands.push(
        setNodeText(f.id, node?.text ?? ''),
        ...moveMembers(doc, promoted, f.id),
        ...removeWithStyle(doc, promoted),
      );
    }
  }
  // Else-grene uden (gyldigt) fragment.
  for (const n of doc.nodes) {
    if (n.type === ELSE_NODE && !s.fragmentOf.has(n.id))
      commands.push(...removeWithStyle(doc, n.id));
  }
  return commands;
}

function withCleanup(doc: DiagramDocument, label: string, command: Command | null): Command | null {
  if (!command) return null;
  const cleanup = cleanupFragments(command.apply(doc).doc);
  return cleanup.length ? composite(label, [command, ...cleanup]) : command;
}

/** Sletning i sekvensdiagrammer: rammer pakkes ud, og tomme rammer ryddes op. */
export function deleteSequenceElement(doc: DiagramDocument, id: string): Command | null {
  const node = doc.nodes.find((n) => n.id === id);
  if (node?.type === FRAGMENT_NODE) return removeFragment(doc, id);
  if (node?.type === ELSE_NODE) return removeElse(doc, id);
  return withCleanup(doc, t('command.delete'), deleteElement(doc, id));
}

/**
 * Flytter en besked ét skridt tidligere (-1) eller senere (+1). Støder den på
 * en rammekant, krydser den kanten i stedet for at bytte plads: ud af rammen,
 * ind i rammen eller over i nabogrenen.
 */
export function moveMessage(doc: DiagramDocument, id: string, delta: -1 | 1): Command | null {
  const s = sequenceStructure(doc);
  if (!s.rowOf.has(id)) return null;
  const label = delta < 0 ? t('command.earlier') : t('command.later');
  const container = s.containerOf.get(id) ?? null;
  const kids = containerChildren(s, container);
  const neighbour = kids[kids.findIndex((k) => k.id === id) + delta];
  const into = (target: string | null) =>
    withCleanup(doc, label, setEdgeData(id, 'in', target ?? undefined, label));

  if (neighbour?.kind === 'message') {
    const index = doc.edges.findIndex((e) => e.id === neighbour.id);
    return withCleanup(doc, label, reorderEdge(doc, id, index, label));
  }
  if (neighbour?.kind === 'fragment') {
    // Ind i nabofragmentet: sidst i dets sidste gren eller først i dets første.
    const operands = (s.operands.get(neighbour.id) ?? []).filter(
      (o) => (s.containerRows.get(o)?.length ?? 0) > 0,
    );
    const target = delta < 0 ? operands.at(-1) : operands[0];
    return target ? into(target) : null;
  }
  if (container === null) return null;
  const owner = s.fragmentOf.get(container) as string;
  const operands = s.operands.get(owner) ?? [owner];
  const sibling = operands[operands.indexOf(container) + delta];
  return into(sibling ?? s.parentOf.get(owner) ?? null);
}

/** Hvor en ny besked skal ind, når en besked eller ramme er valgt. */
export function insertionPoint(
  doc: DiagramDocument,
  selection: string | null,
): { after: string | null; container: string | null } {
  const s = sequenceStructure(doc);
  if (!selection) return { after: null, container: null };
  if (s.rowOf.has(selection))
    return { after: selection, container: s.containerOf.get(selection) ?? null };
  if (s.fragmentOf.has(selection)) {
    // En valgt ramme: sidst i dens sidste gren; en valgt gren: sidst i grenen.
    const container =
      s.fragmentOf.get(selection) === selection
        ? ((s.operands.get(selection) ?? []).at(-1) ?? selection)
        : selection;
    const owner = s.fragmentOf.get(container) as string;
    const rows = s.containerRows.get(container) ?? s.fragmentRows.get(owner) ?? [];
    const last = rows.at(-1);
    return { after: last !== undefined ? (s.messages[last]?.id ?? null) : null, container };
  }
  return { after: null, container: null };
}
