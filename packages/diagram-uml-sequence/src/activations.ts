// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge } from '@schemawerk/core';
import { ASYNC_MESSAGE, REF_EDGE, REPLY_MESSAGE, SYNC_MESSAGE } from './constants';
import { activates, canActivate, containerChain, type SequenceStructure } from './structure';

/** Aktiveringsbjælker: hvilke beskeder der aktiverer, og hvor bjælkerne starter og slutter. */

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

/** En åben aktiveringsbjælke: hvor den startede, og hvor mange der lå under den. */
interface Bar {
  readonly startRow: number;
  readonly depth: number;
  readonly real: boolean;
}

type Bars = Map<string, Bar[]>;

const copyBars = (state: Bars): Bars => new Map([...state].map(([k, v]) => [k, [...v]]));

/**
 * Aktiveringer udledes af beskederne: en aktiverende besked (normalt et
 * synkront kald) aktiverer modtageren, og et svar fra den afslutter dens
 * inderste aktivering. Et kald til sig selv giver en kort, indlejret bjælke.
 * Et synkront kald uden aktivering parres stadig med sit svar, så svaret
 * ikke afslutter en anden bjælke.
 *
 * Rammer: hver gren starter med de bjælker, der gjaldt før rammen. Efter
 * rammen fortsættes fra tilstanden efter den første gren. En bjælke, der
 * ikke lukkes i en gren og ikke kan føres videre, får ingen slutrække (den
 * løber til bunden).
 */
/** En bjælke der aldrig får en slutrække. */
const unclosed = (participant: string, bar: Bar): Activation => ({
  participant,
  startRow: bar.startRow,
  depth: bar.depth,
  endRow: null,
  self: false,
});

export function computeActivations(s: SequenceStructure): Activation[] {
  const result: Activation[] = [];
  let bars: Bars = new Map();
  /** Fragment → tilstanden før dets første gren (hver gren starter her). */
  const entry = new Map<string, Bars>();
  /** Fragment → tilstanden efter dets første gren (den fortsættes fra efter rammen). */
  const after = new Map<string, Bars>();
  const branches: string[] = [];
  /** Bjælker i en gren, der slutter uden at blive ført videre, får ingen slutrække. */
  const discard = (state: Bars, keep: Bars) => {
    for (const [participant, stack] of state)
      for (const bar of stack)
        if (bar.real && !keep.get(participant)?.includes(bar))
          result.push(unclosed(participant, bar));
  };
  const closeTo = (keep: number) => {
    while (branches.length > keep) {
      const owner = s.fragmentOf.get(branches.pop() as string) as string;
      const kept = after.get(owner);
      if (kept) {
        discard(bars, kept);
        bars = copyBars(kept);
      }
      after.delete(owner);
      entry.delete(owner);
    }
  };
  s.messages.forEach((m, row) => {
    if (m.type === REF_EDGE) return;
    const chain = containerChain(s, s.containerOf.get(m.id) ?? null);
    let same = 0;
    while (same < branches.length && branches[same] === chain[same]) same++;
    const switching =
      same < branches.length &&
      same < chain.length &&
      s.fragmentOf.get(branches[same] as string) === s.fragmentOf.get(chain[same] as string);
    closeTo(switching ? same + 1 : same);
    if (switching) {
      const owner = s.fragmentOf.get(chain[same] as string) as string;
      if (!after.has(owner)) after.set(owner, copyBars(bars));
      discard(bars, after.get(owner) as Bars);
      bars = copyBars(entry.get(owner) as Bars);
      branches[same] = chain[same] as string;
    }
    for (const container of chain.slice(branches.length)) {
      const owner = s.fragmentOf.get(container) as string;
      entry.set(owner, copyBars(bars));
      // Er rammen ikke startet i sin første gren, er den første gren tom.
      after.delete(owner);
      if (container !== owner) after.set(owner, copyBars(bars));
      branches.push(container);
    }
    stepBars(m, row, bars, result);
  });
  closeTo(0);
  for (const [participant, stack] of bars)
    for (const bar of stack) if (bar.real) result.push(unclosed(participant, bar));
  return result.sort((a, b) => a.startRow - b.startRow || a.depth - b.depth);
}

/** Opdaterer bjælkerne for én besked og lægger afsluttede bjælker i resultatet. */
function stepBars(m: DiagramEdge, row: number, bars: Bars, result: Activation[]): void {
  const open = (id: string) => bars.get(id) ?? [];
  if (canActivate(m) && m.source === m.target) {
    if (activates(m))
      result.push({
        participant: m.source,
        startRow: row,
        endRow: row,
        depth: open(m.source).filter((b) => b.real).length,
        self: true,
      });
  } else if (m.type === SYNC_MESSAGE || (m.type === ASYNC_MESSAGE && activates(m))) {
    const stack = open(m.target);
    const real = activates(m);
    stack.push({ startRow: row, depth: stack.filter((b) => b.real).length, real });
    bars.set(m.target, stack);
  } else if (m.type === REPLY_MESSAGE && m.source !== m.target) {
    const bar = open(m.source).pop();
    if (bar?.real)
      result.push({
        participant: m.source,
        startRow: bar.startRow,
        depth: bar.depth,
        endRow: row,
        self: false,
      });
  }
}
