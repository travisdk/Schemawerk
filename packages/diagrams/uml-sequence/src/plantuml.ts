// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import {
  ASYNC_MESSAGE,
  ELSE_NODE,
  FRAGMENT_NODE,
  FRAGMENT_OPERATORS,
  MESSAGES,
  PARTICIPANT_NODE,
  REF_EDGE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
  UML_SEQUENCE_TYPE_ID,
} from './constants';
import { cleanupFragments } from './fragments';
import { ManualActivations } from './import-activations';
import { PARTICIPANT_ROLES, participantRole } from './structure';
import { sequenceLines } from './walk';
import { t } from './messages';

const quote = (text: string) => `"${text.replace(/"/g, "'")}"`;

export function toPlantUmlSequence(doc: DiagramDocument): string {
  const out = ['@startuml'];
  if (doc.metadata.title) out.push(`title ${doc.metadata.title}`);
  out.push(
    ...sequenceLines(doc, {
      base: '',
      participant: (n, id) => `${keywordOf(n)} ${quote(n.text)} as ${id}`,
      message(e, src, tgt) {
        const kind = MESSAGES[e.type];
        if (!kind) return null;
        const label = typeof e.data.label === 'string' && e.data.label ? ` : ${e.data.label}` : '';
        return `${src} ${kind.plantuml} ${tgt}${label}`;
      },
      ref: (label, refs) => `ref over ${refs.join(', ')} : ${label}`,
      branch: () => 'else',
      text: (t) => t,
    }),
  );
  out.push('@enduml');
  return `${out.join('\n')}\n`;
}

/** Nøgleordet i PlantUML for en deltager: aktør, en rolle, eller `participant`. */
const keywordOf = (n: DiagramNode): string =>
  n.type === SEQ_ACTOR_NODE ? 'actor' : (participantRole(n) ?? 'participant');

/** Rollen som data, når nøgleordet er en rolle (database, entity, …). */
const roleData = (keyword = ''): DiagramNode['data'] =>
  PARTICIPANT_ROLES.includes(keyword) ? { role: keyword } : {};

/** Typen for et nøgleord: aktør, ellers en deltager (roller er data på den). */
const typeOfKeyword = (keyword = ''): string =>
  keyword === 'actor' ? SEQ_ACTOR_NODE : PARTICIPANT_NODE;

const DECL =
  /^(participant|actor|boundary|control|entity|database|collections|queue)\s+(?:"([^"]*)"|(\S+))(?:\s+as\s+(\S+))?(?:\s+order\s+\d+)?(?:\s+#\S+)?\s*$/;
const NAME = String.raw`(?:"[^"]*"|[^\s"<>:-]+)`;
const MESSAGE = new RegExp(
  String.raw`^(${NAME})\s*(<<--|<<-|<--|<-|-->>|->>|-->|->)\s*(${NAME})\s*(?::\s*(.*))?$`,
);

const FRAGMENT_START = /^(alt|opt|loop|par|break|critical|group)\b\s*(.*)$/;
const ELSE_LINE = /^else\b\s*(.*)$/;
const REF_LINE = /^ref\s+over\s+([^:]+?)\s*(?::\s*(.*))?$/;
const ACTIVATE_LINE = /^(activate|deactivate)\s+(\S+)/;
const END_LINE = /^end(?:\s+\w+)?$/;

const guardText = (raw: string) => {
  const t = raw.trim();
  return t.startsWith('[') && t.endsWith(']') ? t.slice(1, -1).trim() : t;
};

/**
 * Læser deltagere, beskeder og rammer (alt/else, opt, loop, par, break,
 * critical, group) fra PlantUML, også omvendte pile, implicitte deltagere og
 * `ref over A, B : navn` (også over flere linjer til `end ref`). Står der
 * activate-linjer i teksten, bestemmer de hvilke beskeder der aktiverer;
 * ellers udledes aktiveringerne som normalt.
 */
export function fromPlantUmlSequence(text: string): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  let title = '';
  // Åbne rammer; group har ingen ramme her, men skal stadig lukkes af sin end.
  const frames: { fragment: string | null; container: string | null }[] = [];
  const current = () => frames.at(-1)?.container ?? null;
  const activations = new ManualActivations();
  /** En ref over flere linjer: deltagerne og de linjer der er læst indtil videre. */
  let openRef: { participants: string[]; lines: string[] } | null = null;
  const addRef = (participants: readonly string[], label: string) => {
    const ids = participants.map((p) => ensure(p.trim()));
    const first = ids[0];
    const last = ids.at(-1);
    if (!first || !last) return;
    const container = current();
    edges.push({
      id: createId('e'),
      type: REF_EDGE,
      source: first,
      target: last,
      data: { ...(label ? { label } : {}), ...(container ? { in: container } : {}) },
    });
  };
  const ensure = (raw: string, type = PARTICIPANT_NODE, data: DiagramNode['data'] = {}): string => {
    const name = raw.startsWith('"') ? raw.slice(1, -1) : raw;
    const known = byRef.get(raw) ?? byRef.get(name);
    if (known) return known;
    const id = createId('n');
    nodes.push({ id, type, text: name, data });
    byRef.set(name, id);
    return id;
  };
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith("'") || line.startsWith('@')) continue;
    if (openRef) {
      if (/^end\s*ref$/.test(line)) {
        addRef(openRef.participants, openRef.lines.join(' '));
        openRef = null;
      } else openRef.lines.push(line);
      continue;
    }
    if (line.startsWith('title ')) {
      title = line.slice(6).trim();
      continue;
    }
    const refLine = REF_LINE.exec(line);
    if (refLine) {
      const participants = (refLine[1] ?? '').split(',');
      if (refLine[2] !== undefined) addRef(participants, refLine[2].trim());
      else openRef = { participants, lines: [] };
      continue;
    }
    const activate = ACTIVATE_LINE.exec(line);
    if (activate) {
      const who = byRef.get(activate[2] ?? '') ?? byRef.get((activate[2] ?? '').replace(/"/g, ''));
      if (activate[1] === 'activate' && who) activations.activate(edges.at(-1), who);
      activations.seen();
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
      if (byRef.has(name) || (decl[4] && byRef.has(decl[4]))) continue;
      const id = ensure(name, typeOfKeyword(decl[1]), roleData(decl[1]));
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
    title: title || t('type.importedTitle'),
    nodes,
    edges: activations.apply(edges),
  });
  // Tomme rammer og grene giver ingen mening i diagrammet.
  return cleanupFragments(doc).reduce((d, command) => command.apply(d).doc, doc);
}
