import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@diagrammix/core';
import {
  ASYNC_MESSAGE,
  MESSAGES,
  PARTICIPANT_NODE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
  UML_SEQUENCE_TYPE_ID,
} from './constants';
import { isParticipant } from './layout';

const quote = (text: string) => `"${text.replace(/"/g, "'")}"`;

export function toPlantUmlSequence(doc: DiagramDocument): string {
  const out = ['@startuml'];
  if (doc.metadata.title) out.push(`title ${doc.metadata.title}`);
  const ref = new Map<string, string>();
  doc.nodes.filter(isParticipant).forEach((n, i) => {
    const id = `P${i + 1}`;
    ref.set(n.id, id);
    out.push(`${n.type === SEQ_ACTOR_NODE ? 'actor' : 'participant'} ${quote(n.text)} as ${id}`);
  });
  for (const e of doc.edges) {
    const kind = MESSAGES[e.type];
    const s = ref.get(e.source);
    const t = ref.get(e.target);
    if (!kind || !s || !t) continue;
    const label = typeof e.data.label === 'string' && e.data.label ? ` : ${e.data.label}` : '';
    out.push(`${s} ${kind.plantuml} ${t}${label}`);
  }
  out.push('@enduml');
  return `${out.join('\n')}\n`;
}

const DECL =
  /^(participant|actor|boundary|control|entity|database|collections|queue)\s+(?:"([^"]*)"|(\S+))(?:\s+as\s+(\S+))?(?:\s+order\s+\d+)?(?:\s+#\S+)?\s*$/;
const NAME = String.raw`(?:"[^"]*"|[^\s"<>:-]+)`;
const MESSAGE = new RegExp(
  String.raw`^(${NAME})\s*(<<--|<<-|<--|<-|-->>|->>|-->|->)\s*(${NAME})\s*(?::\s*(.*))?$`,
);

/** Læser deltagere og beskeder fra PlantUML (også omvendte pile og implicitte deltagere). */
export function fromPlantUmlSequence(text: string): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  let title = '';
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
    edges.push({ id: createId('e'), type: kind, source, target, data: label ? { label } : {} });
  }
  return createDocument({
    id: createId('doc'),
    diagramType: UML_SEQUENCE_TYPE_ID,
    title: title || 'Sekvensdiagram',
    nodes,
    edges,
  });
}
