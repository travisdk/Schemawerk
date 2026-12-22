// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  BY_ID,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { buildClassDocument, CLASS_NODE } from '@schemawerk/diagram-uml-class';
import { associationOf, type Association } from './associations';
import { typesByName } from './by-name';
import { foreignKeys, idReferenceOf, withoutNavigated, type IdReference } from './class-ids';
import { foldedView, plainView, type ClassView } from './class-view';
import { formatMember } from './member-lines';
import { isPrivate, type CodeMember, type CodeType } from './model';
import { TypeIndex } from './resolve';
import { strongIds } from './strong-ids';

export interface ClassDiagramOptions {
  readonly includePrivate: boolean;
  readonly title: string;
  /** Nedarvede medlemmer vises i de afledte klasser i stedet for i tekniske baseklasser. */
  readonly foldInherited?: boolean;
  /** Alle indlæste typer, når kun nogle vises; id-typer og baseklasser slås op her. */
  readonly model?: readonly CodeType[];
  /** Id-referencer uden navigation: en almindelig association (standard) eller med stereotypen «by id». */
  readonly idReferences?: 'association' | 'by-id';
  /** Skjul felter, der kun er fremmednøglen til en navigation (standard: ja). */
  readonly hideForeignKeys?: boolean;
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

const idEdge = (r: IdReference, ids: Map<CodeType, string>, mode: 'association' | 'by-id') =>
  edge('uml.directed-association', ids.get(r.owner) ?? '', ids.get(r.target) ?? '', {
    label: mode === 'by-id' ? `${BY_ID} ${r.member.name}` : r.member.name,
    targetLabel: r.multiplicity,
  });

/** Typerne der vises. En id-type udelades, når dens entitet er med; så står den som egenskabens type. */
function viewOf(all: readonly CodeType[], options: ClassDiagramOptions) {
  const model = options.model ?? all;
  const byName = typesByName(model);
  const ids = strongIds(model, byName);
  const present = new Set(all);
  const types = all.filter((t) => {
    const id = ids.get(t.name);
    return t.kind !== 'alias' && !(id?.type === t && present.has(id.entity));
  });
  const index = new TypeIndex(types);
  const view: ClassView = options.foldInherited
    ? foldedView(types, index, byName)
    : plainView(types, index);
  return { view, byName, ids, index: new TypeIndex(view.types) };
}

/** Medlemmerne delt i det der står i klassen, associationer og referencer via id. */
function relate(
  type: CodeType,
  { view, byName, ids, index }: ReturnType<typeof viewOf>,
  shown: ReadonlySet<CodeType>,
  includePrivate: boolean,
  hideKeys: boolean,
) {
  const members: CodeMember[] = [];
  const associations: Association[] = [];
  const references: IdReference[] = [];
  for (const member of view.membersOf(type)) {
    if (!includePrivate && isPrivate(member.visibility)) continue;
    const reference = idReferenceOf(type, member, ids, shown, byName);
    const association = reference ? null : associationOf(type, member, index);
    if (reference) references.push(reference);
    if (association) associations.push(association);
    else members.push(member);
  }
  const hidden = hideKeys ? foreignKeys(members, associations) : new Set<CodeMember>();
  return { members: members.filter((m) => !hidden.has(m)), associations, references };
}

/** Bygger et klassediagram af de indlæste typer: klasser, arv, implementering og associationer. */
export function buildClassDiagram(
  all: readonly CodeType[],
  options: ClassDiagramOptions,
): ClassDiagram {
  const context = viewOf(all, options);
  const { view, index } = context;
  const shown = new Set(view.types);
  const ids = new Map(view.types.map((t) => [t, createId('n')] as const));
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const associations: Association[] = [];
  const references: IdReference[] = [];
  for (const type of view.types) {
    const related = relate(
      type,
      context,
      shown,
      options.includePrivate,
      options.hideForeignKeys !== false,
    );
    associations.push(...related.associations);
    references.push(...related.references);
    nodes.push(node(type, ids.get(type) ?? '', related.members));
    for (const base of view.basesOf(type)) {
      if (!base.target || base.target === type || !shown.has(base.target)) continue;
      const kind = base.role === 'implements' ? 'uml.realization' : 'uml.generalization';
      edges.push(edge(kind, ids.get(type) ?? '', ids.get(base.target) ?? '', {}));
    }
  }
  edges.push(...associationEdges(associations, ids));
  edges.push(
    ...withoutNavigated(references, associations).map((r) =>
      idEdge(r, ids, options.idReferences ?? 'association'),
    ),
  );
  const warnings = [...new Set(view.types.map((t) => t.name))]
    .filter((name) => index.isAmbiguous(name))
    .map((name) => `Several types are named ${name}; relations may point to the wrong one.`);
  return { document: buildClassDocument(nodes, edges, options.title), warnings };
}
