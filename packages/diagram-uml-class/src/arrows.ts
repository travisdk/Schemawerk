// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';
import { NOTE_LINK, NOTE_NODE, RELATIONS } from './constants';

/** Pilene i PlantUML og Mermaid, og hvilken relation en importeret pil bliver til. */

/** Pile fra PlantUML. Omvendte pile byttes om, så kilde → mål svarer til vores retning. */
export const ARROWS: Record<string, { kind: string; reverse: boolean }> = {};
for (const [kind, r] of Object.entries(RELATIONS)) {
  ARROWS[r.plantuml] ??= { kind, reverse: false };
}
Object.assign(ARROWS, {
  '<|--': { kind: 'uml.generalization', reverse: true },
  '<|..': { kind: 'uml.realization', reverse: true },
  '--*': { kind: 'uml.composition', reverse: true },
  '--o': { kind: 'uml.aggregation', reverse: true },
  '<--': { kind: 'uml.directed-association', reverse: true },
  '<..': { kind: 'uml.dependency', reverse: true },
});
export const ARROW_PATTERN = Object.keys(ARROWS)
  .sort((a, b) => b.length - a.length)
  .map((a) => a.replace(/[|*.]/g, (c) => `\\${c}`))
  .join('|');

/** Relationstypen for en importeret pil; note-forbindelser vælges når en note er med. */
export function importedRelation(
  nodes: readonly DiagramNode[],
  kind: string,
  source: string,
  target: string,
  label = '',
): string {
  const noteInvolved = [source, target].some(
    (id) => nodes.find((n) => n.id === id)?.type === NOTE_NODE,
  );
  if (noteInvolved) return NOTE_LINK;
  if (kind === NOTE_LINK) return 'uml.dependency';
  return kind === 'uml.dependency' && /^«(by )?id»/.test(label) ? 'uml.directed-association' : kind;
}
