// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@diagrammix/core';
import { arrangeLayered } from '@diagrammix/uml-common';
import {
  CHOICE_NODE,
  FINAL_NODE,
  INITIAL_NODE,
  STATE_NODE,
  TRANSITION,
  UML_STATE_TYPE_ID,
} from './constants';
import { activitiesOf, measureStateNode } from './layout';

const quote = (text: string) => `"${text.replace(/"/g, "'")}"`;

/**
 * Eksporterer som PlantUML. Start- og slutpunkter skrives som [*]; PlantUML
 * skelner ikke mellem flere start- eller slutpunkter, så de slås sammen ved import.
 */
export function toPlantUmlState(doc: DiagramDocument): string {
  const out = ['@startuml'];
  if (doc.metadata.title) out.push(`title ${doc.metadata.title}`);
  const ref = new Map<string, string>();
  let states = 0;
  let choices = 0;
  for (const n of doc.nodes) {
    if (n.type === STATE_NODE) {
      const id = `S${++states}`;
      ref.set(n.id, id);
      out.push(`state ${quote(n.text)} as ${id}`);
      for (const a of activitiesOf(n)) out.push(`${id} : ${a}`);
    } else if (n.type === CHOICE_NODE) {
      const id = `C${++choices}`;
      ref.set(n.id, id);
      out.push(`state ${id} <<choice>>`);
    } else if (n.type === INITIAL_NODE || n.type === FINAL_NODE) {
      ref.set(n.id, '[*]');
    }
  }
  for (const e of doc.edges) {
    const s = ref.get(e.source);
    const t = ref.get(e.target);
    if (!s || !t || e.type !== TRANSITION) continue;
    const label = typeof e.data.label === 'string' && e.data.label ? ` : ${e.data.label}` : '';
    out.push(`${s} --> ${t}${label}`);
  }
  out.push('@enduml');
  return `${out.join('\n')}\n`;
}

const STATE_DECL =
  /^state\s+(?:"([^"]*)"\s+as\s+(\S+)|"([^"]*)"|(\S+)\s+as\s+"([^"]*)"|([^\s{<]+))\s*(?:<<\s*(\w+)\s*>>)?\s*(\{)?\s*$/;
const ACTIVITY = /^([^\s:"]+)\s*:\s*(.+)$/;
const TRANSITION_LINE = /^(\[\*\]|[^\s-]+)\s*-+(?:\w+-+)?>\s*(\[\*\]|[^\s:]+)\s*(?::\s*(.*))?$/;

/** Læser state/[*]/transitioner/aktiviteter/<<choice>> fra PlantUML og arrangerer automatisk. */
export function fromPlantUmlState(text: string): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  let title = '';
  let initial: string | null = null;
  let final: string | null = null;

  const add = (type: string, name: string, ref: string) => {
    const id = createId('n');
    nodes.push({ id, type, text: name, data: { x: 0, y: 0 } });
    byRef.set(ref, id);
    return id;
  };
  const resolve = (raw: string, side: 'source' | 'target') => {
    if (raw === '[*]') {
      if (side === 'source') return (initial ??= add(INITIAL_NODE, '', '[*]start'));
      return (final ??= add(FINAL_NODE, '', '[*]slut'));
    }
    return byRef.get(raw) ?? add(STATE_NODE, raw, raw);
  };

  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith("'") || line.startsWith('@') || line === '}') continue;
    if (line.startsWith('title ')) {
      title = line.slice(6).trim();
      continue;
    }
    const decl = STATE_DECL.exec(line);
    if (decl) {
      const name = decl[1] ?? decl[3] ?? decl[5] ?? decl[6] ?? decl[4] ?? '';
      const ref = decl[2] ?? decl[4] ?? name;
      if (byRef.has(ref)) continue;
      const choice = decl[7]?.toLowerCase() === 'choice';
      add(choice ? CHOICE_NODE : STATE_NODE, choice ? '' : name, ref);
      continue;
    }
    const transition = TRANSITION_LINE.exec(line);
    if (transition) {
      const source = resolve(transition[1] ?? '', 'source');
      const target = resolve(transition[2] ?? '', 'target');
      const label = transition[3]?.trim() ?? '';
      edges.push({
        id: createId('e'),
        type: TRANSITION,
        source,
        target,
        data: label ? { label } : {},
      });
      continue;
    }
    const activity = ACTIVITY.exec(line);
    if (activity) {
      const id = resolve(activity[1] ?? '', 'source');
      const index = nodes.findIndex((n) => n.id === id);
      const node = nodes[index];
      if (node && node.type === STATE_NODE) {
        nodes[index] = {
          ...node,
          data: { ...node.data, activities: [...activitiesOf(node), (activity[2] ?? '').trim()] },
        };
      }
    }
  }

  const positions = arrangeLayered(
    nodes.map((n) => ({ id: n.id, ...measureStateNode(n) })),
    edges.map((e) => ({ source: e.source, target: e.target, direction: 'down' as const })),
  );
  return createDocument({
    id: createId('doc'),
    diagramType: UML_STATE_TYPE_ID,
    title: title || 'Tilstandsdiagram',
    nodes: nodes.map((n) => {
      const p = positions.get(n.id) ?? { x: 0, y: 0 };
      return { ...n, data: { ...n.data, x: p.x, y: p.y } };
    }),
    edges,
  });
}
