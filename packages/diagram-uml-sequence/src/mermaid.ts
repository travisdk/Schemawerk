// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@diagrammix/core';
import { mermaidEscape, mermaidHeader, mermaidUnescape, readMermaid } from '@diagrammix/uml-common';
import {
  ASYNC_MESSAGE,
  ELSE_NODE,
  FRAGMENT_NODE,
  FRAGMENT_OPERATORS,
  PARTICIPANT_NODE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
  UML_SEQUENCE_TYPE_ID,
} from './constants';
import { cleanupFragments } from './fragments';
import { sequenceLines } from './walk';

/** Mermaid-pile: synkron (udfyldt), asynkron (åben) og svar (stiplet med pil). */
const ARROW_OUT: Record<string, string> = {
  [SYNC_MESSAGE]: '->>',
  [ASYNC_MESSAGE]: '-)',
  [REPLY_MESSAGE]: '-->>',
};

/** Ekstra grene hedder `and` i par og `option` i critical; ellers `else`. */
const BRANCH: Record<string, string> = { par: 'and', critical: 'option' };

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
      branch: (operator) => BRANCH[operator] ?? 'else',
      text: mermaidEscape,
    }),
  );
  return `${out.join('\n')}\n`;
}

const DECL = /^(?:create\s+)?(participant|actor)\s+([^\s@]+)(?:@\{.*\})?(?:\s+as\s+(.+))?$/;
const ARROWS = ['<<-->>', '<<->>', '-->>', '->>', '--)', '-)', '--x', '-x', '-->', '->'];
const MESSAGE = new RegExp(
  String.raw`^([^:+<>]+?)\s*(${ARROWS.map((a) => a.replace(/[()]/g, '\\$&')).join('|')})\s*[+-]?\s*([^:]+?)\s*:\s?(.*)$`,
);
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
 * opt, loop, par/and, break, critical/option). Noter, autonumber, rect, box
 * og activate/deactivate ignoreres, da aktiveringer udledes af beskederne.
 */
export function fromMermaidSequence(text: string): DiagramDocument {
  const { title, lines } = readMermaid(text, /^sequenceDiagram\b/);
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  const frames: { fragment: string | null; container: string | null }[] = [];
  const current = () => frames.at(-1)?.container ?? null;
  const ensure = (ref: string, type = PARTICIPANT_NODE, name = ref): string => {
    const known = byRef.get(ref);
    if (known) return known;
    const id = createId('n');
    nodes.push({ id, type, text: mermaidUnescape(name.trim()), data: {} });
    byRef.set(ref, id);
    return id;
  };
  for (const line of lines) {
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
      const operator = start[1] ?? 'opt';
      if (!FRAGMENT_OPERATORS[operator]) {
        frames.push({ fragment: null, container: current() });
        continue;
      }
      const id = createId('n');
      const parent = current();
      nodes.push({
        id,
        type: FRAGMENT_NODE,
        text: mermaidUnescape((start[2] ?? '').trim()),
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
    const target = ensure((msg[3] ?? '').trim());
    const label = mermaidUnescape((msg[4] ?? '').trim());
    const container = current();
    edges.push({
      id: createId('e'),
      type: kindOf(msg[2] ?? '->>'),
      source,
      target,
      data: { ...(label ? { label } : {}), ...(container ? { in: container } : {}) },
    });
  }
  const doc = createDocument({
    id: createId('doc'),
    diagramType: UML_SEQUENCE_TYPE_ID,
    title: title || 'Sekvensdiagram',
    nodes,
    edges,
  });
  return cleanupFragments(doc).reduce((d, command) => command.apply(d).doc, doc);
}
