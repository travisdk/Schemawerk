// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { buildClassDocument, CLASS_NODE } from '@schemawerk/diagram-uml-class';
import { associationOf, type Association } from './associations';
import { formatMember } from './member-lines';
import { isPrivate, type CodeMember, type CodeType } from './model';
import { resolveBases, TypeIndex } from './resolve';

export interface ClassDiagramOptions {
  readonly includePrivate: boolean;
  readonly title: string;
}

const STEREOTYPES = {
  interface: 'interface',
  enum: 'enumeration',
  record: 'record',
  struct: 'struct',
} as const;

function stereotypeOf(type: CodeType): string | null {
  if (type.kind in STEREOTYPES) return STEREOTYPES[type.kind as keyof typeof STEREOTYPES];
  return type.isAbstract ? 'abstract' : null;
}

export const displayName = (type: CodeType) =>
  type.typeParams.length > 0 ? `${type.name}<${type.typeParams.join(', ')}>` : type.name;

function enumLines(type: CodeType): string[] {
  return type.enumValues.map((v) => (v.value !== null ? `${v.name} = ${v.value}` : v.name));
}

function node(type: CodeType, id: string, members: readonly CodeMember[]): DiagramNode {
  const stereotype = stereotypeOf(type);
  const attributes = type.kind === 'enum' ? enumLines(type) : [];
  const operations: string[] = [];
  for (const m of members) {
    if (m.kind === 'method' || m.kind === 'constructor') operations.push(formatMember(m));
    else attributes.push(formatMember(m));
  }
  return {
    id,
    type: CLASS_NODE,
    text: displayName(type),
    data: {
      x: 0,
      y: 0,
      ...(stereotype ? { stereotype } : {}),
      attributes,
      operations,
      ...(type.namespace ? { namespace: type.namespace } : {}),
      module: type.module,
      language: type.language,
    },
  };
}

const edge = (
  type: string,
  source: string,
  target: string,
  data: DiagramEdge['data'],
): DiagramEdge => ({
  id: createId('e'),
  type,
  source,
  target,
  data,
});

/** Associationer begge veje mellem to typer bliver til én (uden retning); resten får en pil. */
function associationEdges(list: readonly Association[], ids: Map<CodeType, string>): DiagramEdge[] {
  const edges: DiagramEdge[] = [];
  const used = new Set<Association>();
  const owned = (a: Association) => ids.get(a.owner) ?? '';
  const targeted = (a: Association) => ids.get(a.target) ?? '';
  for (const a of list) {
    if (used.has(a)) continue;
    const back = list.filter(
      (b) => b !== a && b.owner === a.target && b.target === a.owner && !used.has(b),
    );
    const reverse = back[0];
    const forward = list.filter((b) => b.owner === a.owner && b.target === a.target);
    if (
      reverse &&
      back.length === 1 &&
      forward.length === 1 &&
      a.owner !== a.target &&
      !a.relation &&
      !reverse.relation
    ) {
      used.add(a);
      used.add(reverse);
      edges.push(
        edge('uml.association', owned(a), targeted(a), {
          sourceLabel: reverse.multiplicity,
          targetLabel: a.multiplicity,
        }),
      );
      continue;
    }
    used.add(a);
    const type = a.relation ? `uml.${a.relation}` : 'uml.directed-association';
    edges.push(
      edge(type, owned(a), targeted(a), { label: a.member.name, targetLabel: a.multiplicity }),
    );
  }
  return edges;
}

export interface ClassDiagram {
  readonly document: DiagramDocument;
  readonly warnings: string[];
}

/** Bygger et klassediagram af de indlæste typer: klasser, arv, implementering og associationer. */
export function buildClassDiagram(
  all: readonly CodeType[],
  options: ClassDiagramOptions,
): ClassDiagram {
  const warnings: string[] = [];
  const types = all.filter((t) => t.kind !== 'alias');
  const index = new TypeIndex(types);
  const ids = new Map(types.map((t) => [t, createId('n')] as const));
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const associations: Association[] = [];
  for (const type of types) {
    const visible = type.members.filter((m) => options.includePrivate || !isPrivate(m.visibility));
    const shown: CodeMember[] = [];
    for (const member of visible) {
      const association = associationOf(type, member, index);
      if (association) associations.push(association);
      else shown.push(member);
    }
    nodes.push(node(type, ids.get(type) ?? '', shown));
    for (const base of resolveBases(type, index)) {
      if (!base.target || base.target === type) continue;
      const kind = base.role === 'implements' ? 'uml.realization' : 'uml.generalization';
      edges.push(edge(kind, ids.get(type) ?? '', ids.get(base.target) ?? '', {}));
    }
  }
  edges.push(...associationEdges(associations, ids));
  for (const name of new Set(types.map((t) => t.name)))
    if (index.isAmbiguous(name))
      warnings.push(`Several types are named ${name}; relations may point to the wrong one.`);
  return { document: buildClassDocument(nodes, edges, options.title), warnings };
}
