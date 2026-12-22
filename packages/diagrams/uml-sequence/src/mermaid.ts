// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import {
  mermaidEscape,
  mermaidHeader,
  mermaidUnescape,
  readMermaid,
} from '@schemawerk/diagram-common';
import {
  ASYNC_MESSAGE,
  ELSE_NODE,
  FRAGMENT_NODE,
  FRAGMENT_OPERATORS,
  PARTICIPANT_NODE,
  REF_EDGE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
  UML_SEQUENCE_TYPE_ID,
} from './constants';
import { cleanupFragments } from './fragments';
import { ManualActivations } from './import-activations';
import { sequenceLines } from './walk';
import { t } from './messages';

/** Mermaid-pile: synkron (udfyldt), asynkron (åben) og svar (stiplet med pil). */
const ARROW_OUT: Record<string, string> = {
  [SYNC_MESSAGE]: '->>',
  [ASYNC_MESSAGE]: '-)',
  [REPLY_MESSAGE]: '-->>',
};

/** Ekstra grene hedder `and` i par og `option` i critical; ellers `else`. */
const BRANCH: Record<string, string> = { par: 'and', critical: 'option' };

const GROUP_RECT = 'rect rgba(128, 128, 128, 0.1)';

/** Eksporterer som Mermaid (`sequenceDiagram`) med aktiveringer og rammer. */
export function toMermaidSequence(doc: DiagramDocument): string {
  const out = mermaidHeader('sequenceDiagram', doc.metadata.title);
  out.push(
    ...sequenceLines(doc, {
      base: '  ',
      participant: (n, id) =>
        `${n.type === SEQ_ACTOR_NODE ? 'actor' : 'participant'} ${id} as ${mermaidEscape(n.text)}`,
      message(e, src, tgt) {
        const arrow = ARROW_OUT[e.type];
        if (!arrow) return null;
        const label = typeof e.data.label === 'string' ? e.data.label : '';
        return `${src}${arrow}${tgt}: ${mermaidEscape(label)}`;
      },
      // Mermaid har ingen ref: en note over deltagerne, der begynder med "ref:".
      ref: (label, refs) => `Note over ${refs[0]},${refs.at(-1)}: ref: ${mermaidEscape(label)}`,
      // … og ingen group: et (næsten gennemsigtigt) rect; navnet går tabt.
      fragment: (operator) => (operator === 'group' ? GROUP_RECT : null),
      branch: (operator) => BRANCH[operator] ?? 'else',
      text: mermaidEscape,
    }),
  );
  return `${out.join('\n')}\n`;
}

const DECL = /^(?:create\s+)?(participant|actor)\s+([^\s@]+)(?:@\{.*\})?(?:\s+as\s+(.+))?$/;
const ARROWS = ['<<-->>', '<<->>', '-->>', '->>', '--)', '-)', '--x', '-x', '-->', '->'];
const MESSAGE = new RegExp(
  String.raw`^([^:+<>]+?)\s*(${ARROWS.map((a) => a.replace(/[()]/g, '\\$&')).join('|')})\s*([+-]?)\s*([^:]+?)\s*:\s?(.*)$`,
);
const REF_NOTE = /^note\s+over\s+([^,:]+?)(?:\s*,\s*([^:]+?))?\s*:\s*ref:?\s*(.*)$/i;
const ACTIVATE_LINE = /^(activate|deactivate)\s+(\S+)$/;
const FRAGMENT_START = /^(alt|opt|loop|par|break|critical|rect|box)\b\s*(.*)$/;
const BRANCH_LINE = /^(else|and|option)\b\s*(.*)$/;

function kindOf(arrow: string): string {
  const dotted = arrow.replace(/^<</, '').startsWith('--');
  if (dotted) return REPLY_MESSAGE;
  return arrow.includes(')') || arrow.includes('x') ? ASYNC_MESSAGE : SYNC_MESSAGE;
}

/**
 * Læser Mermaids `sequenceDiagram`: participant/actor (med alias), beskeder
 * (`->>`, `-->>`, `-)`, `--)`, `-x`, `->`, `-->`), rammer (alt/else,
 * opt, loop, par/and, break, critical/option; rect bliver en group) og
 * noter der begynder med "ref:" (bliver en ref). Står der activate-linjer
 * eller `+`/`-` på pilene, bestemmer de aktiveringerne; ellers udledes de.
 * Øvrige noter, autonumber og box ignoreres.
 */
export function fromMermaidSequence(text: string): DiagramDocument {
  const { title, lines } = readMermaid(text, /^sequenceDiagram\b/);
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  const frames: { fragment: string | null; container: string | null }[] = [];
  const current = () => frames.at(-1)?.container ?? null;
  const activations = new ManualActivations();
  const ensure = (ref: string, type = PARTICIPANT_NODE, name = ref): string => {
    const known = byRef.get(ref);
    if (known) return known;
    const id = createId('n');
    nodes.push({ id, type, text: mermaidUnescape(name.trim()), data: {} });
    byRef.set(ref, id);
    return id;
  };
  for (const line of lines) {
    const refNote = REF_NOTE.exec(line);
    if (refNote) {
      const first = ensure((refNote[1] ?? '').trim());
      const last = refNote[2] ? ensure(refNote[2].trim()) : first;
      const label = mermaidUnescape((refNote[3] ?? '').trim());
      const container = current();
      edges.push({
        id: createId('e'),
        type: REF_EDGE,
        source: first,
        target: last,
        data: { ...(label ? { label } : {}), ...(container ? { in: container } : {}) },
      });
      continue;
    }
    const activate = ACTIVATE_LINE.exec(line);
    if (activate) {
      const who = byRef.get(activate[2] ?? '');
      if (activate[1] === 'activate' && who) activations.activate(edges.at(-1), who);
      activations.seen();
      continue;
    }
    const decl = DECL.exec(line);
    if (decl) {
      ensure(
        decl[2] ?? '',
        decl[1] === 'actor' ? SEQ_ACTOR_NODE : PARTICIPANT_NODE,
        decl[3] ?? decl[2],
      );
      continue;
    }
    const start = FRAGMENT_START.exec(line);
    if (start && !MESSAGE.test(line)) {
      // rect er Mermaids farvede område; her en group (uden navn).
      const operator = start[1] === 'rect' ? 'group' : (start[1] ?? 'opt');
      if (!FRAGMENT_OPERATORS[operator]) {
        frames.push({ fragment: null, container: current() });
        continue;
      }
      const id = createId('n');
      const parent = current();
      nodes.push({
        id,
        type: FRAGMENT_NODE,
        text: start[1] === 'rect' ? '' : mermaidUnescape((start[2] ?? '').trim()),
        data: parent ? { operator, in: parent } : { operator },
      });
      frames.push({ fragment: id, container: id });
      continue;
    }
    const branch = BRANCH_LINE.exec(line);
    const top = frames.at(-1);
    if (branch && top?.fragment) {
      const id = createId('n');
      nodes.push({
        id,
        type: ELSE_NODE,
        text: mermaidUnescape((branch[2] ?? '').trim()),
        data: { fragment: top.fragment },
      });
      top.container = id;
      continue;
    }
    if (line === 'end') {
      frames.pop();
      continue;
    }
    const msg = MESSAGE.exec(line);
    if (!msg) continue;
    const source = ensure((msg[1] ?? '').trim());
    const target = ensure((msg[4] ?? '').trim());
    const label = mermaidUnescape((msg[5] ?? '').trim());
    const container = current();
    const edge: DiagramEdge = {
      id: createId('e'),
      type: kindOf(msg[2] ?? '->>'),
      source,
      target,
      data: { ...(label ? { label } : {}), ...(container ? { in: container } : {}) },
    };
    edges.push(edge);
    // ->>+ aktiverer modtageren, -->>- afslutter (som activate/deactivate).
    if (msg[3] === '+') activations.activate(edge, target);
    else if (msg[3] === '-') activations.seen();
  }
  const doc = createDocument({
    id: createId('doc'),
    diagramType: UML_SEQUENCE_TYPE_ID,
    title: title || t('type.importedTitle'),
    nodes,
    edges: activations.apply(edges),
  });
  return cleanupFragments(doc).reduce((d, command) => command.apply(d).doc, doc);
}
