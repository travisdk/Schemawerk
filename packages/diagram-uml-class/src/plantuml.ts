// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { arrangeLayered } from '@schemawerk/uml-common';
import { classSpecOf, normalizeStereotype } from './class-text';
import {
  arrangeDirection,
  CLASS_NODE,
  NOTE_LINK,
  NOTE_NODE,
  RELATIONS,
  relationOf,
  STEREOTYPES,
  UML_CLASS_TYPE_ID,
} from './constants';
import { measureNode } from './layout';
import { t } from './messages';

const IDENTIFIER = /^[\p{L}_][\p{L}\p{N}_]*$/u;

function quote(text: string): string {
  return `"${text.replace(/"/g, "'")}"`;
}

/** Eksporterer klassediagrammet som PlantUML. */
export function toPlantUml(doc: DiagramDocument): string {
  const out = ['@startuml'];
  if (doc.metadata.title) out.push(`title ${doc.metadata.title}`);
  const ref = new Map<string, string>();
  const nameCount = new Map<string, number>();
  for (const node of doc.nodes) {
    if (node.type === CLASS_NODE) nameCount.set(node.text, (nameCount.get(node.text) ?? 0) + 1);
  }
  let alias = 0;
  let noteIndex = 0;
  for (const node of doc.nodes) {
    if (node.type === CLASS_NODE) {
      const spec = classSpecOf(node);
      const plain = IDENTIFIER.test(spec.name) && nameCount.get(spec.name) === 1;
      const id = plain ? spec.name : `C${++alias}`;
      ref.set(node.id, id);
      const head = plain ? spec.name : `${quote(spec.name)} as ${id}`;
      const keyword =
        spec.stereotype === STEREOTYPES.interface
          ? 'interface'
          : spec.stereotype === STEREOTYPES.abstract
            ? 'abstract class'
            : spec.stereotype === STEREOTYPES.enumeration
              ? 'enum'
              : 'class';
      const custom = spec.stereotype && keyword === 'class' ? ` <<${spec.stereotype}>>` : '';
      out.push(`${keyword} ${head}${custom} {`);
      for (const a of spec.attributes) out.push(`  ${a}`);
      if (spec.operations.length > 0) {
        out.push('  --');
        for (const o of spec.operations) out.push(`  ${o}`);
      }
      out.push('}');
    } else if (node.type === NOTE_NODE) {
      const id = `N${++noteIndex}`;
      ref.set(node.id, id);
      out.push(`note as ${id}`, ...node.text.split('\n'), 'end note');
    }
  }
  for (const edge of doc.edges) {
    const relation = relationOf(edge.type);
    const s = ref.get(edge.source);
    const t = ref.get(edge.target);
    if (!relation || !s || !t) continue;
    const text = (key: string) =>
      typeof edge.data[key] === 'string' ? (edge.data[key] as string) : '';
    const sl =
      relation.labels === 'all' && text('sourceLabel') ? ` ${quote(text('sourceLabel'))}` : '';
    const tl =
      relation.labels === 'all' && text('targetLabel') ? `${quote(text('targetLabel'))} ` : '';
    const label = relation.labels !== 'none' && text('label') ? ` : ${text('label')}` : '';
    out.push(`${s}${sl} ${relation.plantuml} ${tl}${t}${label}`);
  }
  out.push('@enduml');
  return `${out.join('\n')}\n`;
}

/** Pile fra PlantUML. Omvendte pile byttes om, så kilde → mål svarer til vores retning. */
export const ARROWS: Record<string, { kind: string; reverse: boolean }> = {};
for (const [kind, r] of Object.entries(RELATIONS)) {
  ARROWS[r.plantuml] = { kind, reverse: false };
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

const NAME = String.raw`(?:"[^"]*"|[^\s"]+)`;
const CLASS_HEAD = new RegExp(
  String.raw`^(abstract\s+class|abstract|class|interface|enum)\s+(?:"([^"]*)"\s+as\s+(\S+)|([^\s{<]+))(?:\s*<<\s*(.*?)\s*>>)?\s*(\{)?\s*(\})?$`,
);
const RELATION = new RegExp(
  String.raw`^(${NAME})\s*(?:"([^"]*)"\s*)?(${ARROW_PATTERN})\s*(?:"([^"]*)"\s*)?(${NAME})\s*(?::\s*(.*))?$`,
);

const unquote = (s: string) => (s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s);

/**
 * Læser den del af PlantUML som Schemawerk' klassediagrammer bruger:
 * class/abstract class/interface/enum med indhold, noter og relationer.
 * Elementerne placeres automatisk.
 */
export function fromPlantUml(text: string): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  let title = '';

  const ensureClass = (ref: string): string => {
    const key = unquote(ref);
    const existing = byRef.get(key);
    if (existing) return existing;
    const id = createId('n');
    nodes.push({
      id,
      type: CLASS_NODE,
      text: key,
      data: { x: 0, y: 0, attributes: [], operations: [] },
    });
    byRef.set(key, id);
    return id;
  };

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? '').trim();
    if (!line || line.startsWith("'") || line.startsWith('@')) continue;
    if (line.startsWith('title ')) {
      title = line.slice(6).trim();
      continue;
    }
    const head = CLASS_HEAD.exec(line);
    if (head) {
      const keyword = head[1]?.replace(/\s+/g, ' ') ?? 'class';
      const name = head[2] ?? head[4] ?? '';
      const ref = head[3] ?? name;
      const stereotype =
        keyword === 'interface'
          ? STEREOTYPES.interface
          : keyword.startsWith('abstract')
            ? STEREOTYPES.abstract
            : keyword === 'enum'
              ? STEREOTYPES.enumeration
              : normalizeStereotype(head[5]);
      const body: string[] = [];
      if (head[6] && !head[7]) {
        for (i++; i < lines.length && (lines[i] ?? '').trim() !== '}'; i++)
          body.push((lines[i] ?? '').trim());
      }
      const separator = body.findIndex((l) => /^-{2,}$|^={2,}$|^\.{2,}$|^_{2,}$/.test(l));
      const members = body.filter((l) => l && !/^-{2,}$|^={2,}$|^\.{2,}$|^_{2,}$/.test(l));
      const attributes =
        separator >= 0
          ? body.slice(0, separator).filter(Boolean)
          : members.filter((l) => !l.includes('('));
      const operations =
        separator >= 0
          ? body.slice(separator + 1).filter((l) => l && !/^-{2,}$/.test(l))
          : members.filter((l) => l.includes('('));
      const id = ensureClass(ref);
      const index = nodes.findIndex((n) => n.id === id);
      nodes[index] = {
        id,
        type: CLASS_NODE,
        text: name,
        data: {
          x: 0,
          y: 0,
          ...(stereotype ? { stereotype } : {}),
          attributes,
          operations,
        },
      };
      continue;
    }
    const noteBlock = /^note\s+as\s+(\S+)$/.exec(line);
    const noteInline = /^note\s+"([^"]*)"\s+as\s+(\S+)$/.exec(line);
    if (noteBlock || noteInline) {
      let noteText = noteInline?.[1]?.replace(/\\n/g, '\n') ?? '';
      if (noteBlock) {
        const body: string[] = [];
        for (i++; i < lines.length && (lines[i] ?? '').trim() !== 'end note'; i++)
          body.push(lines[i] ?? '');
        noteText = body.join('\n').trim();
      }
      const id = createId('n');
      nodes.push({ id, type: NOTE_NODE, text: noteText, data: { x: 0, y: 0 } });
      byRef.set(noteBlock?.[1] ?? noteInline?.[2] ?? id, id);
      continue;
    }
    const rel = RELATION.exec(line);
    if (rel) {
      const arrow = ARROWS[rel[3] ?? ''];
      if (!arrow) continue;
      let source = ensureClass(rel[1] ?? '');
      let target = ensureClass(rel[5] ?? '');
      let sourceLabel = rel[2] ?? '';
      let targetLabel = rel[4] ?? '';
      if (arrow.reverse) {
        [source, target] = [target, source];
        [sourceLabel, targetLabel] = [targetLabel, sourceLabel];
      }
      const kind = importedRelation(nodes, arrow.kind, source, target);
      const label = rel[6]?.trim() ?? '';
      edges.push({
        id: createId('e'),
        type: kind,
        source,
        target,
        data: {
          ...(label ? { label } : {}),
          ...(sourceLabel ? { sourceLabel } : {}),
          ...(targetLabel ? { targetLabel } : {}),
        },
      });
    }
  }

  return buildClassDocument(nodes, edges, title);
}

/** Relationstypen for en importeret pil; note-forbindelser vælges når en note er med. */
export function importedRelation(
  nodes: readonly DiagramNode[],
  kind: string,
  source: string,
  target: string,
): string {
  const noteInvolved = [source, target].some(
    (id) => nodes.find((n) => n.id === id)?.type === NOTE_NODE,
  );
  return noteInvolved ? NOTE_LINK : kind === NOTE_LINK ? 'uml.dependency' : kind;
}

/** Placerer importerede klasser og noter automatisk og laver dokumentet. */
export function buildClassDocument(
  nodes: readonly DiagramNode[],
  edges: readonly DiagramEdge[],
  title: string,
): DiagramDocument {
  const positions = arrangeLayered(
    nodes.map((n) => ({ id: n.id, ...measureNode(n) })),
    edges.map((e) => ({
      source: e.source,
      target: e.target,
      direction: arrangeDirection(e.type),
    })),
  );
  const placed = nodes.map((n) => {
    const p = positions.get(n.id) ?? { x: 0, y: 0 };
    return { ...n, data: { ...n.data, x: p.x, y: p.y } };
  });
  return createDocument({
    id: createId('doc'),
    diagramType: UML_CLASS_TYPE_ID,
    title: title || t('type.importedTitle'),
    nodes: placed,
    edges,
  });
}
