import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@diagrammix/core';
import {
  ASYNC_MESSAGE,
  ELSE_NODE,
  FRAGMENT_NODE,
  FRAGMENT_OPERATORS,
  MESSAGES,
  PARTICIPANT_NODE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
  UML_SEQUENCE_TYPE_ID,
} from './constants';
import { cleanupFragments } from './fragments';
import {
  computeActivations,
  containerChain,
  isParticipant,
  operatorOf,
  sequenceStructure,
} from './structure';

const quote = (text: string) => `"${text.replace(/"/g, "'")}"`;

export function toPlantUmlSequence(doc: DiagramDocument): string {
  const out = ['@startuml'];
  if (doc.metadata.title) out.push(`title ${doc.metadata.title}`);
  const s = sequenceStructure(doc);
  const ref = new Map<string, string>();
  doc.nodes.filter(isParticipant).forEach((n, i) => {
    const id = `P${i + 1}`;
    ref.set(n.id, id);
    out.push(`${n.type === SEQ_ACTOR_NODE ? 'actor' : 'participant'} ${quote(n.text)} as ${id}`);
  });
  const activations = computeActivations(s.messages);
  const guard = (id: string) => {
    const text = s.nodeById.get(id)?.text ?? '';
    return text ? ` ${text}` : '';
  };
  // Åbne grene fra yderst til inderst; rammer åbnes og lukkes når beskedernes grene skifter.
  const open: string[] = [];
  const indent = () => '  '.repeat(open.length);
  const close = (keep: number) => {
    while (open.length > keep) {
      open.pop();
      out.push(`${indent()}end`);
    }
  };
  s.messages.forEach((e, row) => {
    const kind = MESSAGES[e.type];
    const src = ref.get(e.source);
    const tgt = ref.get(e.target);
    if (!kind || !src || !tgt) return;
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
      out.push(`${'  '.repeat(same)}else${guard(branch)}`);
      same++;
    }
    for (const container of chain.slice(open.length)) {
      const owner = s.fragmentOf.get(container) as string;
      out.push(`${indent()}${operatorOf(s.nodeById.get(owner))}${guard(owner)}`);
      if (container !== owner) out.push(`${indent()}else${guard(container)}`);
      open.push(container);
    }
    const label = typeof e.data.label === 'string' && e.data.label ? ` : ${e.data.label}` : '';
    out.push(`${indent()}${src} ${kind.plantuml} ${tgt}${label}`);
    for (const a of activations) {
      const who = ref.get(a.participant);
      if (a.startRow === row) out.push(`${indent()}activate ${who}`);
      if (a.endRow === row) out.push(`${indent()}deactivate ${who}`);
    }
  });
  close(0);
  out.push('@enduml');
  return `${out.join('\n')}\n`;
}

const DECL =
  /^(participant|actor|boundary|control|entity|database|collections|queue)\s+(?:"([^"]*)"|(\S+))(?:\s+as\s+(\S+))?(?:\s+order\s+\d+)?(?:\s+#\S+)?\s*$/;
const NAME = String.raw`(?:"[^"]*"|[^\s"<>:-]+)`;
const MESSAGE = new RegExp(
  String.raw`^(${NAME})\s*(<<--|<<-|<--|<-|-->>|->>|-->|->)\s*(${NAME})\s*(?::\s*(.*))?$`,
);

const FRAGMENT_START = /^(alt|opt|loop|par|break|critical|group)\b\s*(.*)$/;
const ELSE_LINE = /^else\b\s*(.*)$/;
const END_LINE = /^end(?:\s+\w+)?$/;

const guardText = (raw: string) => {
  const t = raw.trim();
  return t.startsWith('[') && t.endsWith(']') ? t.slice(1, -1).trim() : t;
};

/**
 * Læser deltagere, beskeder og rammer (alt/else, opt, loop, par, break,
 * critical) fra PlantUML, også omvendte pile og implicitte deltagere.
 * activate/deactivate ignoreres, da aktiveringer udledes af beskederne.
 */
export function fromPlantUmlSequence(text: string): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  let title = '';
  // Åbne rammer; group har ingen ramme her, men skal stadig lukkes af sin end.
  const frames: { fragment: string | null; container: string | null }[] = [];
  const current = () => frames.at(-1)?.container ?? null;
  const ensure = (raw: string, type = PARTICIPANT_NODE): string => {
    const name = raw.startsWith('"') ? raw.slice(1, -1) : raw;
    const known = byRef.get(raw) ?? byRef.get(name);
    if (known) return known;
    const id = createId('n');
    nodes.push({ id, type, text: name, data: {} });
    byRef.set(name, id);
    return id;
  };
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith("'") || line.startsWith('@')) continue;
    if (line.startsWith('title ')) {
      title = line.slice(6).trim();
      continue;
    }
    const start = FRAGMENT_START.exec(line);
    if (start && !MESSAGE.test(line)) {
      const operator = start[1] ?? 'opt';
      if (operator === 'group' || !FRAGMENT_OPERATORS[operator]) {
        frames.push({ fragment: null, container: current() });
        continue;
      }
      const id = createId('n');
      const parent = current();
      nodes.push({
        id,
        type: FRAGMENT_NODE,
        text: guardText(start[2] ?? ''),
        data: parent ? { operator, in: parent } : { operator },
      });
      frames.push({ fragment: id, container: id });
      continue;
    }
    const otherwise = ELSE_LINE.exec(line);
    const top = frames.at(-1);
    if (otherwise && top?.fragment) {
      const id = createId('n');
      nodes.push({
        id,
        type: ELSE_NODE,
        text: guardText(otherwise[1] ?? ''),
        data: { fragment: top.fragment },
      });
      top.container = id;
      continue;
    }
    if (END_LINE.test(line)) {
      frames.pop();
      continue;
    }
    const decl = DECL.exec(line);
    if (decl) {
      const name = decl[2] ?? decl[3] ?? '';
      const type = decl[1] === 'actor' ? SEQ_ACTOR_NODE : PARTICIPANT_NODE;
      if (byRef.has(name) || (decl[4] && byRef.has(decl[4]))) continue;
      const id = ensure(name, type);
      if (decl[4]) byRef.set(decl[4], id);
      continue;
    }
    const msg = MESSAGE.exec(line);
    if (!msg) continue;
    const arrow = msg[2] ?? '->';
    const reverse = arrow.startsWith('<');
    let source = ensure(msg[1] ?? '');
    let target = ensure(msg[3] ?? '');
    if (reverse) [source, target] = [target, source];
    const plain = arrow.replace(/[<>]/g, '');
    const kind = plain.startsWith('--')
      ? REPLY_MESSAGE
      : arrow.includes('>>') || arrow.includes('<<')
        ? ASYNC_MESSAGE
        : SYNC_MESSAGE;
    const label = msg[4]?.trim() ?? '';
    const container = current();
    edges.push({
      id: createId('e'),
      type: kind,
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
  // Tomme rammer og grene giver ingen mening i diagrammet.
  return cleanupFragments(doc).reduce((d, command) => command.apply(d).doc, doc);
}
