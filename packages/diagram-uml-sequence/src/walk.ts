// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';
import { REF_EDGE } from './constants';
import { activationsOff } from './layout';
import { computeActivations, type Activation } from './activations';
import { containerChain, isParticipant, operatorOf, sequenceStructure } from './structure';

/** Det der adskiller PlantUML og Mermaid, når et sekvensdiagram skrives som tekst. */
export interface SequenceDialect {
  /** Indrykning af alle linjer (Mermaid indrykker under `sequenceDiagram`). */
  readonly base: string;
  participant(node: DiagramNode, ref: string): string;
  message(edge: DiagramEdge, source: string, target: string): string | null;
  /** En ref-ramme hen over deltagerne (refs i rækkefølge). */
  ref(label: string, participants: readonly string[]): string;
  /** Nøgleord for en rammetype, hvis dialekten kalder den noget andet (fx Mermaid: group → rect). */
  fragment?(operator: string, guard: string): string | null;
  /** Nøgleordet der starter en ekstra gren, fx `else` (Mermaid: `and` i par). */
  branch(operator: string): string;
  /** Tekst i betingelser. */
  text(value: string): string;
}

/**
 * Skriver deltagere, beskeder, aktiveringer og rammer i tidsorden. Rammer
 * åbnes og lukkes når beskedernes grene skifter, og indrykkes efter dybde.
 */
/**
 * Aktiverings- og deaktiveringslinjer for en række. En bjælke der starter før en ramme og slutter i
 * flere grene, er én aktivering i teksten: `started` husker hvilke der allerede er skrevet.
 */
function activationLines(
  activations: readonly Activation[],
  row: number,
  ref: ReadonlyMap<string, string>,
  indent: string,
  started: Set<string>,
): string[] {
  const out: string[] = [];
  for (const a of activations) {
    const who = ref.get(a.participant);
    const key = `${a.startRow}:${a.participant}`;
    if (a.startRow === row && !started.has(key)) out.push(`${indent}activate ${who}`);
    if (a.startRow === row) started.add(key);
    if (a.endRow === row) out.push(`${indent}deactivate ${who}`);
  }
  return out;
}

export function sequenceLines(doc: DiagramDocument, dialect: SequenceDialect): string[] {
  const out: string[] = [];
  const s = sequenceStructure(doc);
  const ref = new Map<string, string>();
  doc.nodes.filter(isParticipant).forEach((n, i) => {
    const id = `P${i + 1}`;
    ref.set(n.id, id);
    out.push(`${dialect.base}${dialect.participant(n, id)}`);
  });
  const activations = activationsOff(doc) ? [] : computeActivations(s);
  const participantRefs = [...ref.values()];
  const order = doc.nodes.filter(isParticipant).map((n) => n.id);
  /** Deltagerne en ref dækker (fra den første til den sidste i rækken). */
  const covered = (e: DiagramEdge) => {
    const [a, b] = [order.indexOf(e.source), order.indexOf(e.target)].sort((p, q) => p - q) as [
      number,
      number,
    ];
    return participantRefs.slice(a, b + 1);
  };
  const guard = (id: string) => {
    const text = s.nodeById.get(id)?.text ?? '';
    return text ? ` ${dialect.text(text)}` : '';
  };
  const started = new Set<string>();
  const operator = (container: string) =>
    operatorOf(s.nodeById.get(s.fragmentOf.get(container) ?? ''));
  // Åbne grene fra yderst til inderst.
  const open: string[] = [];
  const at = (depth: number) => `${dialect.base}${'  '.repeat(depth)}`;
  const close = (keep: number) => {
    while (open.length > keep) {
      open.pop();
      out.push(`${at(open.length)}end`);
    }
  };
  s.messages.forEach((e, row) => {
    const src = ref.get(e.source);
    const tgt = ref.get(e.target);
    const line =
      src && tgt
        ? e.type === REF_EDGE
          ? dialect.ref(typeof e.data.label === 'string' ? e.data.label : '', covered(e))
          : dialect.message(e, src, tgt)
        : null;
    if (!line) return;
    const chain = containerChain(s, s.containerOf.get(e.id) ?? null);
    let same = 0;
    while (same < open.length && open[same] === chain[same]) same++;
    const switching =
      same < open.length &&
      same < chain.length &&
      s.fragmentOf.get(open[same] ?? '') === s.fragmentOf.get(chain[same] ?? '');
    close(switching ? same + 1 : same);
    if (switching) {
      const branch = chain[same] as string;
      open[same] = branch;
      out.push(`${at(same)}${dialect.branch(operator(branch))}${guard(branch)}`);
    }
    for (const container of chain.slice(open.length)) {
      const owner = s.fragmentOf.get(container) as string;
      out.push(
        `${at(open.length)}${
          dialect.fragment?.(operator(owner), s.nodeById.get(owner)?.text ?? '') ??
          `${operator(owner)}${guard(owner)}`
        }`,
      );
      if (container !== owner)
        out.push(`${at(open.length)}${dialect.branch(operator(owner))}${guard(container)}`);
      open.push(container);
    }
    out.push(`${at(open.length)}${line}`);
    out.push(...activationLines(activations, row, ref, at(open.length), started));
  });
  close(0);
  return out;
}
