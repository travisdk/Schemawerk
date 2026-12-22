// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { arrangeUseCases } from './arrange';
import {
  ACTOR_NODE,
  ASSOCIATION,
  EXTEND,
  GENERALIZATION,
  INCLUDE,
  SYSTEM_NODE,
  UML_USECASE_TYPE_ID,
  USECASE_NODE,
} from './constants';
import { systemOf } from './layout';
import { t } from './messages';

const quote = (text: string) => `"${text.replace(/"/g, "'")}"`;

/** Eksporterer use case-diagrammet som PlantUML. */
export function toPlantUmlUseCase(doc: DiagramDocument): string {
  const out = ['@startuml', 'left to right direction'];
  if (doc.metadata.title) out.push(`title ${doc.metadata.title}`);
  const ref = new Map<string, string>();
  let actors = 0;
  let cases = 0;
  for (const n of doc.nodes) {
    if (n.type === ACTOR_NODE) {
      const id = `A${++actors}`;
      ref.set(n.id, id);
      out.push(`actor ${quote(n.text)} as ${id}`);
    }
  }
  const useCase = (n: DiagramNode, indent: string) => {
    const id = `UC${++cases}`;
    ref.set(n.id, id);
    out.push(`${indent}usecase ${quote(n.text)} as ${id}`);
  };
  for (const s of doc.nodes.filter((n) => n.type === SYSTEM_NODE)) {
    out.push(`rectangle ${quote(s.text)} {`);
    for (const n of doc.nodes)
      if (n.type === USECASE_NODE && systemOf(n) === s.id) useCase(n, '  ');
    out.push('}');
  }
  const systems = new Set(doc.nodes.filter((n) => n.type === SYSTEM_NODE).map((n) => n.id));
  for (const n of doc.nodes) {
    if (n.type === USECASE_NODE && !systems.has(systemOf(n) ?? '')) useCase(n, '');
  }
  for (const e of doc.edges) {
    const s = ref.get(e.source);
    const t = ref.get(e.target);
    if (!s || !t) continue;
    const label = typeof e.data.label === 'string' && e.data.label ? ` : ${e.data.label}` : '';
    if (e.type === ASSOCIATION) out.push(`${s} -- ${t}${label}`);
    else if (e.type === INCLUDE) out.push(`${s} ..> ${t} : <<include>>`);
    else if (e.type === EXTEND) out.push(`${s} ..> ${t} : <<extend>>`);
    else if (e.type === GENERALIZATION) out.push(`${s} --|> ${t}`);
  }
  out.push('@enduml');
  return `${out.join('\n')}\n`;
}

const DECLARATION =
  /^(actor|usecase)\s+(?:"([^"]*)"|:([^:]+):|\(([^)]+)\)|([^\s"]+))(?:\s+as\s+(\S+))?\s*$/;
const BOUNDARY = /^(?:rectangle|package|frame)\s+(?:"([^"]*)"|(\S+))(?:\s+as\s+\S+)?\s*\{\s*$/;
const REF = String.raw`(?:"[^"]*"|:[^:]+:|\([^)]+\)|[^\s"():]+)`;
const RELATION = new RegExp(
  String.raw`^(${REF})\s*(<\|--|--\|>|<\|-|-\|>|<\.\.|\.\.>|<\.|\.>|<--|-->|<-|->|--|-|\.\.)\s*(${REF})\s*(?::\s*(.*))?$`,
);

/**
 * Læser den del af PlantUML som use case-diagrammer bruger: actor, usecase
 * (også :Navn: og (Navn)), rectangle/package som systemgrænse og relationer
 * med <<include>>/<<extend>>. Elementerne placeres automatisk.
 */
export function fromPlantUmlUseCase(text: string): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const byRef = new Map<string, string>();
  let title = '';
  let currentSystem: string | null = null;

  const add = (type: string, name: string, ref: string, system: string | null) => {
    const id = createId('n');
    nodes.push({ id, type, text: name, data: { x: 0, y: 0, ...(system ? { system } : {}) } });
    byRef.set(ref, id);
    return id;
  };
  const implicit = new Set<string>();
  const resolve = (raw: string): string => {
    const known = byRef.get(raw);
    if (known) return known;
    const shortName = raw.replace(/^[:("]|[:)"]$/g, '').trim();
    if (!raw.startsWith(':') && !raw.startsWith('(')) implicit.add(shortName);
    if (raw.startsWith(':') && raw.endsWith(':')) {
      const name = raw.slice(1, -1).trim();
      return byRef.get(name) ?? add(ACTOR_NODE, name, raw, null);
    }
    if (raw.startsWith('(') && raw.endsWith(')')) {
      const name = raw.slice(1, -1).trim();
      return byRef.get(name) ?? add(USECASE_NODE, name, raw, currentSystem);
    }
    const name = raw.startsWith('"') ? raw.slice(1, -1) : raw;
    const found = byRef.get(name);
    if (found) return found;
    const id = add(USECASE_NODE, name, raw, currentSystem);
    byRef.set(name, id);
    return id;
  };

  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith("'") || line.startsWith('@') || line.endsWith('direction'))
      continue;
    if (line.startsWith('title ')) {
      title = line.slice(6).trim();
      continue;
    }
    const boundary = BOUNDARY.exec(line);
    if (boundary) {
      const name = boundary[1] ?? boundary[2] ?? t('default.system');
      currentSystem = createId('n');
      nodes.push({ id: currentSystem, type: SYSTEM_NODE, text: name, data: { x: 0, y: 0 } });
      continue;
    }
    if (line === '}') {
      currentSystem = null;
      continue;
    }
    const decl = DECLARATION.exec(line);
    if (decl) {
      const type = decl[1] === 'actor' ? ACTOR_NODE : USECASE_NODE;
      const name = (decl[2] ?? decl[3] ?? decl[4] ?? decl[5] ?? '').trim();
      const system = type === USECASE_NODE ? currentSystem : null;
      // Er elementet allerede brugt (implicit) i en relation, rettes det i stedet for at dublere.
      const existing = implicit.has(name) ? byRef.get(name) : undefined;
      if (existing) {
        const index = nodes.findIndex((n) => n.id === existing);
        const node = nodes[index];
        if (node) {
          nodes[index] = { ...node, type, data: { x: 0, y: 0, ...(system ? { system } : {}) } };
        }
        implicit.delete(name);
        if (decl[6]) byRef.set(decl[6], existing);
        continue;
      }
      const id = add(type, name, decl[6] ?? name, system);
      byRef.set(name, id);
      continue;
    }
    const rel = RELATION.exec(line);
    if (!rel) continue;
    let source = resolve(rel[1] ?? '');
    let target = resolve(rel[3] ?? '');
    const arrow = rel[2] ?? '--';
    const label = rel[4]?.trim() ?? '';
    if (arrow.startsWith('<')) [source, target] = [target, source];
    let type: string;
    if (/<<\s*include\s*>>/i.test(label)) type = INCLUDE;
    else if (/<<\s*extend\s*>>/i.test(label)) type = EXTEND;
    else if (arrow.includes('|')) type = GENERALIZATION;
    else type = ASSOCIATION;
    const kindOf = (id: string) => nodes.find((n) => n.id === id)?.type;
    if (type === ASSOCIATION && kindOf(source) === USECASE_NODE && kindOf(target) === ACTOR_NODE) {
      [source, target] = [target, source];
    }
    const name = type === ASSOCIATION ? label : '';
    edges.push({ id: createId('e'), type, source, target, data: name ? { label: name } : {} });
  }

  const draft = createDocument({
    id: createId('doc'),
    diagramType: UML_USECASE_TYPE_ID,
    title: title || t('type.importedTitle'),
    nodes,
    edges,
  });
  const positions = arrangeUseCases(draft);
  return {
    ...draft,
    nodes: draft.nodes.map((n) => {
      const p = positions.get(n.id);
      return p ? { ...n, data: { ...n.data, x: p.x, y: p.y } } : n;
    }),
  };
}
