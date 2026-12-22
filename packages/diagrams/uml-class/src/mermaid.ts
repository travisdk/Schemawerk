// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  allElements,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { mermaidHeader, readMermaid } from '@schemawerk/diagram-common';
import { classSpecOf, normalizeStereotype } from './class-text';
import { CLASS_NODE, NOTE_LINK, NOTE_NODE, relationOf } from './constants';
import { ARROW_PATTERN, ARROWS, importedRelation } from './arrows';
import { buildClassDocument } from './plantuml';

/** Mermaid-id'er holdes til ASCII; andre navne får et alias med navnet som etiket. */
const PLAIN_ID = /^[A-Za-z_][A-Za-z0-9_]*$/;

const quote = (text: string) => `"${text.replace(/"/g, "'")}"`;

/**
 * Eksporterer klassediagrammet som Mermaid (`classDiagram`). Relationspilene
 * er de samme som i PlantUML. Noder skrives som `note for Klasse "tekst"`,
 * knyttet til den første klasse noten er forbundet med.
 */
export function toMermaidClass(doc: DiagramDocument): string {
  const { nodes, edges } = allElements(doc);
  const out = mermaidHeader('classDiagram', doc.metadata.title);
  const ref = new Map<string, string>();
  const nameCount = new Map<string, number>();
  for (const node of nodes) {
    if (node.type === CLASS_NODE) nameCount.set(node.text, (nameCount.get(node.text) ?? 0) + 1);
  }
  let alias = 0;
  for (const node of nodes) {
    if (node.type !== CLASS_NODE) continue;
    const spec = classSpecOf(node);
    const plain = PLAIN_ID.test(spec.name) && nameCount.get(spec.name) === 1;
    const id = plain ? spec.name : `C${++alias}`;
    ref.set(node.id, id);
    const members = [...spec.attributes, ...spec.operations];
    const annotation = spec.stereotype ? `<<${spec.stereotype}>>` : '';
    if (plain && !members.some((m) => /[{}]/.test(m))) {
      if (!annotation && members.length === 0) {
        out.push(`  class ${id}`);
        continue;
      }
      out.push(`  class ${id} {`);
      if (annotation) out.push(`    ${annotation}`);
      for (const m of members) out.push(`    ${m}`);
      out.push('  }');
    } else {
      out.push(plain ? `  class ${id}` : `  class ${id}[${quote(spec.name)}]`);
      if (annotation) out.push(`  ${annotation} ${id}`);
      for (const m of members) out.push(`  ${id} : ${m}`);
    }
  }
  for (const edge of edges) {
    const relation = relationOf(edge.type);
    const s = ref.get(edge.source);
    const t = ref.get(edge.target);
    if (!relation || !s || !t || edge.type === NOTE_LINK) continue;
    const text = (key: string) =>
      typeof edge.data[key] === 'string' ? (edge.data[key] as string) : '';
    const sl =
      relation.labels === 'all' && text('sourceLabel') ? ` ${quote(text('sourceLabel'))}` : '';
    const tl =
      relation.labels === 'all' && text('targetLabel') ? `${quote(text('targetLabel'))} ` : '';
    const label = relation.labels !== 'none' && text('label') ? ` : ${text('label')}` : '';
    out.push(`  ${s}${sl} ${relation.plantuml} ${tl}${t}${label}`);
  }
  for (const node of nodes) {
    if (node.type !== NOTE_NODE) continue;
    const linked = edges
      .filter((e) => e.type === NOTE_LINK && (e.source === node.id || e.target === node.id))
      .map((e) => ref.get(e.source === node.id ? e.target : e.source))
      .find(Boolean);
    const text = quote(node.text.replace(/\n/g, '\\n'));
    out.push(linked ? `  note for ${linked} ${text}` : `  note ${text}`);
  }
  return `${out.join('\n')}\n`;
}

const CLASS_LINE =
  /^class\s+([^\s[{~:]+)(?:~[^~]*~)?(?:\[\s*"([^"]*)"\s*\])?(?::::\S+)?\s*(\{)?\s*(\})?$/;
const ANNOTATION_LINE = /^<<\s*(.*?)\s*>>\s+(\S+)$/;
const MEMBER_LINE = /^([^\s:"]+)\s*:\s*(.+)$/;
const NOTE_FOR = /^note\s+for\s+(\S+)\s+"([^"]*)"$/;
const NOTE_FREE = /^note\s+"([^"]*)"$/;
const NAME = String.raw`(?:"[^"]*"|[^\s"]+)`;
const RELATION = new RegExp(
  String.raw`^(${NAME})\s*(?:"([^"]*)"\s*)?(${ARROW_PATTERN})\s*(?:"([^"]*)"\s*)?(${NAME})\s*(?::\s*(.*))?$`,
);

const KNOWN: Record<string, string> = {
  interface: 'interface',
  abstract: 'abstract',
  enumeration: 'enumeration',
  enum: 'enumeration',
};
const stereotypeOf = (raw: string) => KNOWN[raw.trim().toLowerCase()] ?? normalizeStereotype(raw);

/**
 * Læser Mermaids `classDiagram`: klasser med og uden krop, etiketter
 * (`class A["Navn"]`), annotationer (`<<interface>>`), medlemmer skrevet som
 * `A : +x`, relationer med multipliciteter og noter. Placeres automatisk.
 */
export function fromMermaidClass(text: string): DiagramDocument {
  const { title, lines } = readMermaid(text, /^classDiagram(-v2)?\b/);
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  const ensure = (raw: string): DiagramNode => {
    const key = raw.replace(/~[^~]*~$/, '').replace(/^"|"$/g, '');
    const existing = nodes.find((n) => n.id === byRef.get(key));
    if (existing) return existing;
    const node: DiagramNode = {
      id: createId('n'),
      type: CLASS_NODE,
      text: key,
      data: { x: 0, y: 0, attributes: [], operations: [] },
    };
    nodes.push(node);
    byRef.set(key, node.id);
    return node;
  };
  const update = (node: DiagramNode, patch: Partial<DiagramNode>) => {
    nodes[nodes.findIndex((n) => n.id === node.id)] = { ...node, ...patch };
  };
  const addMember = (node: DiagramNode, member: string) => {
    const key = member.includes('(') ? 'operations' : 'attributes';
    const list = Array.isArray(node.data[key]) ? (node.data[key] as string[]) : [];
    update(node, { data: { ...node.data, [key]: [...list, member] } });
  };
  const annotate = (node: DiagramNode, raw: string) => {
    const stereotype = stereotypeOf(raw);
    const { stereotype: _old, ...rest } = node.data;
    update(node, { data: stereotype ? { ...rest, stereotype } : rest });
  };
  const current = (id: string) => nodes.find((n) => n.id === id) as DiagramNode;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (
      line === '}' ||
      /^(direction|namespace|style|classDef|cssClass|click|link|callback)\b/.test(line)
    )
      continue;
    const cls = CLASS_LINE.exec(line);
    if (cls) {
      const node = ensure(cls[1] ?? '');
      if (cls[2] !== undefined) update(node, { text: cls[2] });
      if (cls[3] && !cls[4]) {
        for (i++; i < lines.length && lines[i] !== '}'; i++) {
          const member = lines[i] ?? '';
          const annotation = /^<<\s*(.*?)\s*>>$/.exec(member);
          if (annotation) annotate(current(node.id), annotation[1] ?? '');
          else addMember(current(node.id), member);
        }
      }
      continue;
    }
    const annotation = ANNOTATION_LINE.exec(line);
    if (annotation) {
      annotate(ensure(annotation[2] ?? ''), annotation[1] ?? '');
      continue;
    }
    const noteFor = NOTE_FOR.exec(line);
    const noteFree = NOTE_FREE.exec(line);
    if (noteFor || noteFree) {
      const id = createId('n');
      const body = (noteFor?.[2] ?? noteFree?.[1] ?? '').replace(/\\n/g, '\n');
      nodes.push({ id, type: NOTE_NODE, text: body, data: { x: 0, y: 0 } });
      if (noteFor) {
        const target = ensure(noteFor[1] ?? '').id;
        edges.push({ id: createId('e'), type: NOTE_LINK, source: id, target, data: {} });
      }
      continue;
    }
    const rel = RELATION.exec(line);
    const arrow = rel ? ARROWS[rel[3] ?? ''] : undefined;
    if (rel && arrow) {
      let source = ensure(rel[1] ?? '').id;
      let target = ensure(rel[5] ?? '').id;
      let sourceLabel = rel[2] ?? '';
      let targetLabel = rel[4] ?? '';
      if (arrow.reverse) {
        [source, target] = [target, source];
        [sourceLabel, targetLabel] = [targetLabel, sourceLabel];
      }
      const label = rel[6]?.trim() ?? '';
      edges.push({
        id: createId('e'),
        type: importedRelation(nodes, arrow.kind, source, target, label),
        source,
        target,
        data: {
          ...(label ? { label } : {}),
          ...(sourceLabel ? { sourceLabel } : {}),
          ...(targetLabel ? { targetLabel } : {}),
        },
      });
      continue;
    }
    const member = MEMBER_LINE.exec(line);
    if (member) addMember(ensure(member[1] ?? ''), (member[2] ?? '').trim());
  }
  return buildClassDocument(nodes, edges, title);
}
