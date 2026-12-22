// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import {
  CHOICE_NODE,
  FINAL_NODE,
  INITIAL_NODE,
  STATE_NODE,
  TRANSITION,
  UML_STATE_TYPE_ID,
} from './constants';
import { hasChildren, stateTree } from './hierarchy';
import { activitiesOf } from './layout';
import { arrangeStates } from './structure';
import { t } from './messages';

const quote = (text: string) => `"${text.replace(/"/g, "'")}"`;

/**
 * Skriver tilstande og transitioner som PlantUML/Mermaid-linjer. Sammensatte
 * tilstande bliver `state … { … }`-blokke; start- og slutpunkter skrives som
 * [*] i blokken for den tilstand, de ligger i (dér betyder [*] netop den
 * tilstands start/slut). Transitioner mellem elementer i samme tilstand
 * skrives i dens blok, resten på øverste niveau.
 */
export function stateLines(
  doc: DiagramDocument,
  options: { readonly indent: string; readonly separateBlock: boolean },
): string[] {
  const tree = stateTree(doc);
  const ref = new Map<string, string>();
  let states = 0;
  let choices = 0;
  for (const n of doc.nodes) {
    if (n.type === STATE_NODE) ref.set(n.id, `S${++states}`);
    else if (n.type === CHOICE_NODE) ref.set(n.id, `C${++choices}`);
    else if (n.type === INITIAL_NODE || n.type === FINAL_NODE) ref.set(n.id, '[*]');
  }
  const isPseudo = (id: string) => ref.get(id) === '[*]';
  /** Den blok (tilstand eller øverste niveau) en transition skal skrives i. */
  const scopeOf = (source: string, target: string): string | null => {
    if (isPseudo(source)) return tree.parent.get(source) ?? null;
    if (isPseudo(target)) return tree.parent.get(target) ?? null;
    // To elementer i samme tilstand: inde i dens blok.
    const p = tree.parent.get(source) ?? null;
    return p === (tree.parent.get(target) ?? null) ? p : null;
  };
  const out: string[] = [];
  const write = (container: string | null, pad: string) => {
    for (const n of tree.children.get(container) ?? []) {
      const id = ref.get(n.id);
      if (!id || id === '[*]') continue;
      if (n.type === CHOICE_NODE) {
        out.push(`${pad}state ${id} <<choice>>`);
        continue;
      }
      if (hasChildren(tree, n.id)) {
        if (options.separateBlock) {
          out.push(`${pad}state ${quote(n.text)} as ${id}`, `${pad}state ${id} {`);
        } else out.push(`${pad}state ${quote(n.text)} as ${id} {`);
        write(n.id, pad + options.indent);
        out.push(`${pad}}`);
      } else out.push(`${pad}state ${quote(n.text)} as ${id}`);
      for (const a of activitiesOf(n)) out.push(`${pad}${id} : ${a}`);
    }
    for (const e of doc.edges) {
      const s = ref.get(e.source);
      const t = ref.get(e.target);
      if (!s || !t || e.type !== TRANSITION) continue;
      if (scopeOf(e.source, e.target) !== container) continue;
      const label = typeof e.data.label === 'string' && e.data.label ? ` : ${e.data.label}` : '';
      out.push(`${pad}${s} --> ${t}${label}`);
    }
  };
  write(null, '');
  return out;
}

/**
 * Eksporterer som PlantUML. Start- og slutpunkter skrives som [*]; PlantUML
 * skelner ikke mellem flere start- eller slutpunkter i samme blok, så de slås
 * sammen ved import.
 */
export function toPlantUmlState(doc: DiagramDocument): string {
  const out = ['@startuml'];
  if (doc.metadata.title) out.push(`title ${doc.metadata.title}`);
  out.push(...stateLines(doc, { indent: '  ', separateBlock: false }));
  out.push('@enduml');
  return `${out.join('\n')}\n`;
}

/** `state Navn`, med alias, `<<choice>>`, en aktivitet efter `:` og `{` for en sammensat tilstand. */
const STATE_DECL =
  /^state\s+(?:"([^"]*)"\s+as\s+(\S+)|"([^"]*)"|(\S+)\s+as\s+"([^"]*)"|([^\s{<:]+))\s*(?:<<\s*(\w+)\s*>>)?\s*(?::\s*([^{]+?))?\s*(\{)?\s*$/;
const ACTIVITY = /^([^\s:"]+)\s*:\s*(.+)$/;
const TRANSITION_LINE = /^(\[\*\]|[^\s-]+)\s*-+(?:\w+-+)?>\s*(\[\*\]|[^\s:]+)\s*(?::\s*(.*))?$/;

/**
 * Læser state/[*]/transitioner/aktiviteter/<<choice>> og indlejrede
 * `state X { … }`-blokke fra PlantUML og arrangerer automatisk.
 */
export function fromPlantUmlState(text: string): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  let title = '';
  // Start/slut pr. blok ('' = øverste niveau).
  const initial = new Map<string, string>();
  const final = new Map<string, string>();
  const stack: string[] = [];
  const scope = () => stack[stack.length - 1] ?? '';

  const add = (type: string, name: string, ref: string | null) => {
    const id = createId('n');
    const parent = scope();
    nodes.push({ id, type, text: name, data: { x: 0, y: 0, ...(parent ? { parent } : {}) } });
    if (ref !== null) byRef.set(ref, id);
    return id;
  };
  /** Føjer en aktivitet (fx «entry / …») til en tilstand. */
  const addActivity = (id: string, text: string) => {
    const index = nodes.findIndex((n) => n.id === id);
    const node = nodes[index];
    if (node && node.type === STATE_NODE)
      nodes[index] = { ...node, data: { ...node.data, activities: [...activitiesOf(node), text] } };
  };
  const resolve = (raw: string, side: 'source' | 'target') => {
    if (raw === '[*]') {
      const map = side === 'source' ? initial : final;
      const known = map.get(scope());
      if (known) return known;
      const id = add(side === 'source' ? INITIAL_NODE : FINAL_NODE, '', null);
      map.set(scope(), id);
      return id;
    }
    return byRef.get(raw) ?? add(STATE_NODE, raw, raw);
  };

  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith("'") || line.startsWith('@')) continue;
    if (line === '}') {
      stack.pop();
      continue;
    }
    if (line.startsWith('title ')) {
      title = line.slice(6).trim();
      continue;
    }
    const decl = STATE_DECL.exec(line);
    if (decl) {
      const name = decl[1] ?? decl[3] ?? decl[5] ?? decl[6] ?? decl[4] ?? '';
      const ref = decl[2] ?? decl[4] ?? name;
      const opens = decl[9] === '{';
      let id = byRef.get(ref);
      if (!id) {
        const choice = decl[7]?.toLowerCase() === 'choice';
        id = add(choice ? CHOICE_NODE : STATE_NODE, choice ? '' : name, ref);
      }
      const description = decl[8]?.trim();
      if (description) addActivity(id, description);
      if (opens) stack.push(id);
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
    if (activity) addActivity(resolve(activity[1] ?? '', 'source'), (activity[2] ?? '').trim());
  }

  const doc = createDocument({
    id: createId('doc'),
    diagramType: UML_STATE_TYPE_ID,
    title: title || t('type.importedTitle'),
    nodes,
    edges,
  });
  const positions = arrangeStates(doc);
  return {
    ...doc,
    nodes: doc.nodes.map((n) => {
      const p = positions.get(n.id) ?? { x: 0, y: 0 };
      return { ...n, data: { ...n.data, x: p.x, y: p.y } };
    }),
  };
}
