// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@diagrammix/core';
import {
  ELSE_NODE,
  FRAGMENT_NODE,
  FRAGMENT_OPERATORS,
  MESSAGES,
  ASYNC_MESSAGE,
  PARTICIPANT_NODE,
  REF_EDGE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
} from './constants';

export function isParticipant(node: DiagramNode): boolean {
  return node.type === PARTICIPANT_NODE || node.type === SEQ_ACTOR_NODE;
}

/**
 * Et fragment (alt, loop, ...) har én eller flere grene. Den første gren er
 * fragmentnoden selv; de øvrige er else-noder. En gren kaldes en "beholder":
 * beskeder og indlejrede fragmenter peger på deres beholder med `data.in`.
 */
export interface SequenceStructure {
  readonly participants: readonly DiagramNode[];
  /** Gyldige beskeder i tidsorden; indekset er beskedens række. */
  readonly messages: readonly DiagramEdge[];
  readonly rowOf: ReadonlyMap<string, number>;
  /** Gyldige fragmenter i dokumentorden. */
  readonly fragments: readonly DiagramNode[];
  /** Fragment → dets grene (fragmentet selv først, så else-grenene i dokumentorden). */
  readonly operands: ReadonlyMap<string, readonly string[]>;
  /** Beholder (gren) → fragmentet den tilhører. */
  readonly fragmentOf: ReadonlyMap<string, string>;
  /** Fragment → den beholder det ligger i (null: øverste niveau). */
  readonly parentOf: ReadonlyMap<string, string | null>;
  /** Besked → dens beholder (null: øverste niveau). */
  readonly containerOf: ReadonlyMap<string, string | null>;
  /** Fragment → hvor mange fragmenter det ligger inden i. */
  readonly depthOf: ReadonlyMap<string, number>;
  /** Beholder → rækkerne for alle beskeder i den (også i indlejrede fragmenter), sorteret. */
  readonly containerRows: ReadonlyMap<string, readonly number[]>;
  /** Fragment → rækkerne for alle beskeder i alle dets grene, sorteret. */
  readonly fragmentRows: ReadonlyMap<string, readonly number[]>;
  readonly nodeById: ReadonlyMap<string, DiagramNode>;
}

const inOf = (data: Record<string, unknown>): string | null =>
  typeof data.in === 'string' ? data.in : null;

export function sequenceStructure(doc: DiagramDocument): SequenceStructure {
  const participants = doc.nodes.filter(isParticipant);
  const ids = new Set(participants.map((p) => p.id));
  // Beskeder og ref-rammer: hver har sin række i tiden.
  const messages = doc.edges.filter(
    (e) => (MESSAGES[e.type] || e.type === REF_EDGE) && ids.has(e.source) && ids.has(e.target),
  );
  const rowOf = new Map(messages.map((m, i) => [m.id, i]));
  const nodeById = new Map(doc.nodes.map((n) => [n.id, n]));

  const fragments = doc.nodes.filter(
    (n) => n.type === FRAGMENT_NODE && typeof n.data.operator === 'string',
  );
  const fragmentIds = new Set(fragments.map((f) => f.id));
  const operands = new Map<string, string[]>(fragments.map((f) => [f.id, [f.id]]));
  const fragmentOf = new Map<string, string>(fragments.map((f) => [f.id, f.id]));
  for (const n of doc.nodes) {
    const owner = typeof n.data.fragment === 'string' ? n.data.fragment : null;
    if (n.type !== ELSE_NODE || !owner || !fragmentIds.has(owner)) continue;
    operands.get(owner)?.push(n.id);
    fragmentOf.set(n.id, owner);
  }

  // Forældre tildeles i dokumentorden og afvises, hvis de ville give en kreds.
  const parentOf = new Map<string, string | null>();
  for (const f of fragments) {
    let parent = inOf(f.data);
    if (parent !== null && !fragmentOf.has(parent)) parent = null;
    for (let c = parent; c !== null;) {
      const owner = fragmentOf.get(c) as string;
      if (owner === f.id) {
        parent = null;
        break;
      }
      c = parentOf.get(owner) ?? null;
    }
    parentOf.set(f.id, parent);
  }
  const depthOf = new Map<string, number>();
  const depth = (f: string): number => {
    const known = depthOf.get(f);
    if (known !== undefined) return known;
    const parent = parentOf.get(f) ?? null;
    const d = parent === null ? 0 : depth(fragmentOf.get(parent) as string) + 1;
    depthOf.set(f, d);
    return d;
  };
  fragments.forEach((f) => depth(f.id));

  const containerOf = new Map<string, string | null>();
  const containerRows = new Map<string, number[]>();
  const fragmentRows = new Map<string, number[]>();
  messages.forEach((m, row) => {
    const own = inOf(m.data);
    const container = own !== null && fragmentOf.has(own) ? own : null;
    containerOf.set(m.id, container);
    for (let c = container; c !== null;) {
      const owner = fragmentOf.get(c) as string;
      containerRows.set(c, [...(containerRows.get(c) ?? []), row]);
      const fr = fragmentRows.get(owner) ?? [];
      if (fr.at(-1) !== row) fragmentRows.set(owner, [...fr, row]);
      c = parentOf.get(owner) ?? null;
    }
  });

  return {
    participants,
    messages,
    rowOf,
    fragments,
    operands,
    fragmentOf,
    parentOf,
    containerOf,
    depthOf,
    containerRows,
    fragmentRows,
    nodeById,
  };
}

export function operatorOf(node: DiagramNode | undefined): string {
  const op = node?.data.operator;
  return typeof op === 'string' && FRAGMENT_OPERATORS[op] ? op : 'opt';
}

/** Beholderne fra yderst til inderst, som en besked eller beholder ligger i. */
export function containerChain(s: SequenceStructure, container: string | null): string[] {
  const chain: string[] = [];
  for (let c = container; c !== null;) {
    chain.unshift(c);
    c = s.parentOf.get(s.fragmentOf.get(c) as string) ?? null;
  }
  return chain;
}

export interface ContainerChild {
  readonly kind: 'message' | 'fragment';
  readonly id: string;
  readonly first: number;
  readonly last: number;
}

/** De direkte beskeder og fragmenter i en beholder, i tidsorden (tomme fragmenter udelades). */
export function containerChildren(
  s: SequenceStructure,
  container: string | null,
): ContainerChild[] {
  const kids: ContainerChild[] = [];
  s.messages.forEach((m, row) => {
    if (s.containerOf.get(m.id) === container)
      kids.push({ kind: 'message', id: m.id, first: row, last: row });
  });
  for (const f of s.fragments) {
    const rows = s.fragmentRows.get(f.id);
    if ((s.parentOf.get(f.id) ?? null) !== container || !rows?.length) continue;
    kids.push({ kind: 'fragment', id: f.id, first: rows[0] ?? 0, last: rows.at(-1) ?? 0 });
  }
  return kids.sort((a, b) => a.first - b.first);
}

/** En aktiveringsbjælke på en livslinje, angivet i beskedrækker. */
export interface Activation {
  readonly participant: string;
  readonly startRow: number;
  /** Rækken hvor svaret afslutter bjælken; null hvis den aldrig afsluttes. */
  readonly endRow: number | null;
  /** 0 for den yderste bjælke, 1 for en bjælke oven på den osv. */
  readonly depth: number;
  /** Kort bjælke for et kald til sig selv. */
  readonly self: boolean;
}

/** Synkrone kald (række) → rækken for deres svar (uanset aktiveringsbjælker). */
export function callReplies(messages: readonly DiagramEdge[]): Map<number, number> {
  const open = new Map<string, number[]>();
  const result = new Map<number, number>();
  messages.forEach((m, row) => {
    if (m.type === SYNC_MESSAGE && m.source !== m.target) {
      open.set(m.target, [...(open.get(m.target) ?? []), row]);
    } else if (m.type === REPLY_MESSAGE && m.source !== m.target) {
      const start = open.get(m.source)?.pop();
      if (start !== undefined) result.set(start, row);
    }
  });
  return result;
}

/**
 * Om en besked aktiverer modtageren. Standard: synkrone kald ja, asynkrone
 * nej; `data.activate` (true/false) ændrer det for den enkelte besked.
 */
export function activates(m: DiagramEdge): boolean {
  if (m.type !== SYNC_MESSAGE && m.type !== ASYNC_MESSAGE) return false;
  const own = m.data.activate;
  return typeof own === 'boolean' ? own : m.type === SYNC_MESSAGE;
}

/** Kan beskeden have en aktiveringsbjælke (og dermed slås til og fra)? */
export function canActivate(m: DiagramEdge): boolean {
  return m.type === SYNC_MESSAGE || m.type === ASYNC_MESSAGE;
}

/**
 * Aktiveringer udledes af beskederne: en aktiverende besked (normalt et
 * synkront kald) aktiverer modtageren, og et svar fra den afslutter dens
 * inderste aktivering. Et kald til sig selv giver en kort, indlejret bjælke.
 * Et synkront kald uden aktivering parres stadig med sit svar, så svaret
 * ikke afslutter en anden bjælke.
 */
export function computeActivations(messages: readonly DiagramEdge[]): Activation[] {
  const open = new Map<string, { startRow: number; depth: number; real: boolean }[]>();
  const result: Activation[] = [];
  const depthOf = (id: string) => (open.get(id) ?? []).filter((b) => b.real).length;
  messages.forEach((m, row) => {
    if (m.type === REF_EDGE) return;
    if (canActivate(m) && m.source === m.target) {
      if (activates(m))
        result.push({
          participant: m.source,
          startRow: row,
          endRow: row,
          depth: depthOf(m.source),
          self: true,
        });
    } else if (m.type === SYNC_MESSAGE || (m.type === ASYNC_MESSAGE && activates(m))) {
      const stack = open.get(m.target) ?? [];
      const real = activates(m);
      stack.push({ startRow: row, depth: depthOf(m.target), real });
      open.set(m.target, stack);
    } else if (m.type === REPLY_MESSAGE && m.source !== m.target) {
      const bar = open.get(m.source)?.pop();
      if (bar?.real)
        result.push({
          participant: m.source,
          startRow: bar.startRow,
          depth: bar.depth,
          endRow: row,
          self: false,
        });
    }
  });
  for (const [participant, stack] of open) {
    for (const bar of stack)
      if (bar.real)
        result.push({
          participant,
          startRow: bar.startRow,
          depth: bar.depth,
          endRow: null,
          self: false,
        });
  }
  return result.sort((a, b) => a.startRow - b.startRow || a.depth - b.depth);
}
