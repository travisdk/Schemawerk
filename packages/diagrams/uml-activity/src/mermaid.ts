// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { arrangeActivity } from './arrange';
import {
  ACTION_NODE,
  BAR_NODE,
  CONTROL_FLOW,
  DECISION_NODE,
  END_NODE,
  FLOW_END_NODE,
  LANE_NODE,
  START_NODE,
  UML_ACTIVITY_TYPE_ID,
} from './constants';
import { laneOf } from './layout';
import { t } from './messages';

/** Mermaids udvidede nodeformer (Mermaid 11.3+) for hver nodetype. */
const SHAPES: Record<string, string> = {
  [ACTION_NODE]: 'rounded',
  [START_NODE]: 'sm-circ',
  [END_NODE]: 'fr-circ',
  [FLOW_END_NODE]: 'cross-circ',
  [DECISION_NODE]: 'diam',
  [BAR_NODE]: 'fork',
};

const TYPE_BY_SHAPE: Record<string, string> = {
  rounded: ACTION_NODE,
  rect: ACTION_NODE,
  stadium: ACTION_NODE,
  'sm-circ': START_NODE,
  'small-circle': START_NODE,
  start: START_NODE,
  'fr-circ': END_NODE,
  'framed-circle': END_NODE,
  stop: END_NODE,
  'cross-circ': FLOW_END_NODE,
  'crossed-circle': FLOW_END_NODE,
  diam: DECISION_NODE,
  diamond: DECISION_NODE,
  decision: DECISION_NODE,
  fork: BAR_NODE,
  join: BAR_NODE,
};

const escape = (text: string) => text.replace(/"/g, '#quot;');
const unescape = (text: string) => text.replace(/#quot;/g, '"');

/**
 * Eksporterer som Mermaid-flowchart (vises bl.a. direkte på GitHub).
 * Svømmebaner bliver subgraphs.
 */
export function toMermaidActivity(doc: DiagramDocument): string {
  const out = ['flowchart TD'];
  if (doc.metadata.title) out.unshift('---', `title: ${doc.metadata.title}`, '---');
  // Nummereres i den rækkefølge noderne skrives, så formatet er stabilt frem og tilbage.
  const ref = new Map<string, string>();
  const declare = (n: DiagramNode, indent: string) => {
    ref.set(n.id, `n${ref.size + 1}`);
    const label = n.type === ACTION_NODE ? escape(n.text) : ' ';
    out.push(
      `${indent}${ref.get(n.id)}@{ shape: ${SHAPES[n.type] ?? 'rounded'}, label: "${label}" }`,
    );
  };
  const lanes = doc.nodes.filter((n) => n.type === LANE_NODE);
  const laneIds = new Set(lanes.map((l) => l.id));
  for (const n of doc.nodes) {
    if (n.type !== LANE_NODE && !laneIds.has(laneOf(n) ?? '')) declare(n, '  ');
  }
  lanes.forEach((lane, i) => {
    out.push(`  subgraph L${i + 1} ["${escape(lane.text)}"]`);
    for (const n of doc.nodes) if (laneOf(n) === lane.id) declare(n, '    ');
    out.push('  end');
  });
  for (const e of doc.edges) {
    const s = ref.get(e.source);
    const t = ref.get(e.target);
    if (!s || !t) continue;
    const guard =
      typeof e.data.label === 'string' && e.data.label ? `|"${escape(e.data.label)}"|` : '';
    out.push(`  ${s} -->${guard} ${t}`);
  }
  return `${out.join('\n')}\n`;
}

const EXTENDED = /^([\w-]+)@\{\s*(.*?)\s*\}$/;
const CLASSIC =
  /^([\w-]+)\s*(\(\(\(|\(\(|\(\[|\[\[|\(|\[|\{\{|\{|>)\s*"?(.*?)"?\s*(\)\)\)|\)\)|\]\)|\]\]|\)|\]|\}\}|\}|\])$/;
const SUBGRAPH = /^subgraph\s+([\w-]+)(?:\s*\[\s*"?(.*?)"?\s*\])?\s*$/;

/**
 * Læser et Mermaid-flowchart: udvidede former (@{ shape: … }), klassiske
 * former ((…), {…}, ((…)), (((…)))), kanter med tekst og subgraphs som
 * svømmebaner. Elementerne placeres automatisk.
 */
export function fromMermaidActivity(text: string): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  let title = '';
  let lane: string | null = null;

  const define = (ref: string, type: string, label: string) => {
    const existing = byRef.get(ref);
    const data = { x: 0, y: 0, ...(lane ? { lane } : {}) };
    const text = type === ACTION_NODE ? unescape(label.trim()) || ref : '';
    if (existing) {
      const i = nodes.findIndex((n) => n.id === existing);
      const prev = nodes[i];
      if (prev) nodes[i] = { ...prev, type, text, data: { ...prev.data, ...data } };
      return existing;
    }
    const id = createId('n');
    nodes.push({ id, type, text, data });
    byRef.set(ref, id);
    return id;
  };

  const parseNode = (raw: string): string | null => {
    const s = raw.trim();
    const ext = EXTENDED.exec(s);
    if (ext) {
      const props = Object.fromEntries(
        [...(ext[2] ?? '').matchAll(/(\w+)\s*:\s*("([^"]*)"|[^,]+)/g)].map((m) => [
          m[1],
          (m[3] ?? m[2] ?? '').trim(),
        ]),
      );
      return define(
        ext[1] ?? '',
        TYPE_BY_SHAPE[props.shape ?? ''] ?? ACTION_NODE,
        props.label ?? '',
      );
    }
    const classic = CLASSIC.exec(s);
    if (classic) {
      const open = classic[2] ?? '';
      const label = classic[3] ?? '';
      const type =
        open === '((('
          ? END_NODE
          : open === '(('
            ? label.trim()
              ? ACTION_NODE
              : START_NODE
            : open.startsWith('{')
              ? DECISION_NODE
              : ACTION_NODE;
      return define(classic[1] ?? '', type, label);
    }
    if (/^[\w-]+$/.test(s)) return byRef.get(s) ?? define(s, ACTION_NODE, s);
    return null;
  };

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? '').trim().replace(/;$/, '');
    if (
      !line ||
      line.startsWith('%%') ||
      /^(flowchart|graph)\b/.test(line) ||
      /^(classDef|class|style|direction)\b/.test(line)
    )
      continue;
    if (line === '---') {
      for (i++; i < lines.length && (lines[i] ?? '').trim() !== '---'; i++) {
        const m = /^title:\s*(.*)$/.exec((lines[i] ?? '').trim());
        if (m) title = m[1] ?? '';
      }
      continue;
    }
    const sub = SUBGRAPH.exec(line);
    if (sub) {
      lane = createId('n');
      nodes.push({
        id: lane,
        type: LANE_NODE,
        text: unescape(sub[2] ?? sub[1] ?? t('default.lane')),
        data: { x: 0, y: 0 },
      });
      continue;
    }
    if (line === 'end') {
      lane = null;
      continue;
    }
    // Kæder som "a --> b -->|ja| c" og "a -- tekst --> b".
    const parts = line.split(
      new RegExp(String.raw`\s*(-->\s*\|[^|]*\||--\s+[^-].*?\s+-->|-->|---|==>|-\.->)\s*`),
    );
    if (parts.length >= 3) {
      let previous = parseNode(parts[0] ?? '');
      for (let p = 1; p + 1 < parts.length; p += 2) {
        const arrow = parts[p] ?? '';
        const next = parseNode(parts[p + 1] ?? '');
        const guard = /\|([^|]*)\|/.exec(arrow)?.[1] ?? /^--\s+(.*?)\s+-->$/.exec(arrow)?.[1] ?? '';
        if (previous && next) {
          const label = unescape(guard.replace(/^"|"$/g, '').trim());
          edges.push({
            id: createId('e'),
            type: CONTROL_FLOW,
            source: previous,
            target: next,
            data: label ? { label } : {},
          });
        }
        previous = next;
      }
      continue;
    }
    parseNode(line);
  }

  // Med svømmebaner lægges elementer uden bane (fx et startpunkt uden for alle
  // subgraphs) i deres nabos bane, så forløbet ikke springer ud af banerne.
  if (nodes.some((n) => n.type === LANE_NODE)) {
    for (let pass = 0; pass < nodes.length; pass++) {
      let changed = false;
      nodes.forEach((n, i) => {
        if (n.type === LANE_NODE || laneOf(n)) return;
        const neighbor = edges
          .flatMap((e) => (e.source === n.id ? [e.target] : e.target === n.id ? [e.source] : []))
          .map((id) => nodes.find((m) => m.id === id))
          .find((m) => m && laneOf(m));
        const lane = neighbor ? laneOf(neighbor) : null;
        if (lane) {
          nodes[i] = { ...n, data: { ...n.data, lane } };
          changed = true;
        }
      });
      if (!changed) break;
    }
  }

  const draft = createDocument({
    id: createId('doc'),
    diagramType: UML_ACTIVITY_TYPE_ID,
    title: title || t('type.importedTitle'),
    nodes,
    edges,
  });
  const positions = arrangeActivity(draft);
  return {
    ...draft,
    nodes: draft.nodes.map((n) => {
      const p = positions.get(n.id);
      return p ? { ...n, data: { ...n.data, x: p.x, y: p.y } } : n;
    }),
  };
}
