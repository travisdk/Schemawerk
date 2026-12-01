// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { parseMember, type ParsedMember } from './member-lines';

/** Klassediagrammet som en sprogneutral model, som C#- og TypeScript-generatorerne tegner ud fra. */

export type Multiplicity = '1' | '0..1' | '0..*' | '1..*';

export type ClassKind = 'class' | 'abstract' | 'interface' | 'enum' | 'record' | 'struct';

export interface ViewMember extends ParsedMember {
  /** Relationen en association-egenskab viser (`composition`), eller null. */
  readonly tag: string | null;
  /** Multiplicitet for egenskaber der kommer af en association; null for almindelige attributter. */
  readonly multiplicity: Multiplicity | null;
}

export interface ViewClass {
  readonly id: string;
  readonly name: string;
  readonly typeParams: readonly string[];
  readonly kind: ClassKind;
  readonly namespace: string;
  readonly module: string | null;
  readonly members: readonly ViewMember[];
  readonly enumValues: readonly { readonly name: string; readonly value: string | null }[];
  /** Overklasse (arv). */
  readonly extends: readonly string[];
  /** Implementerede interfaces. */
  readonly implements: readonly string[];
}

export interface ClassView {
  readonly classes: readonly ViewClass[];
  readonly warnings: readonly string[];
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

const toViewMember = (
  p: ParsedMember,
  tag: string | null,
  multiplicity: Multiplicity | null,
): ViewMember => ({
  ...p,
  tag,
  multiplicity,
});

/** Multiplicitet fra en tekst (`0..*`, `1`, `*`); ukendt giver null. */
/** Navnet på en node uden generics, og generic-parametrene. */
import { isClassNode, kindOf, nameAndParams, unknownStereotype } from './view-kinds';
import { addEdge } from './view-edges';

/** Egenskaberne et klassediagram giver: attributter, operationer og associationer. */
export function readClassView(doc: DiagramDocument): ClassView {
  const warnings: string[] = [];
  const byId = new Map(doc.nodes.map((n) => [n.id, n] as const));
  const classes = doc.nodes.filter(isClassNode);
  const members = new Map<string, ViewMember[]>();
  const bases = new Map<string, { extends: string[]; implements: string[] }>();
  for (const node of classes) {
    const enumNode = kindOf(node) === 'enum';
    const lines = enumNode
      ? []
      : [...strings(node.data.attributes), ...strings(node.data.operations)];
    const parsed = lines.flatMap((line) => {
      const m = parseMember(line);
      return m ? [toViewMember(m, null, null)] : [];
    });
    members.set(node.id, parsed);
    bases.set(node.id, { extends: [], implements: [] });
  }
  for (const edge of doc.edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) continue;
    addEdge(edge, source, target, { members, bases, byId, warnings });
  }
  for (const node of classes) {
    if (kindOf(node) === 'enum' && strings(node.data.operations).length > 0)
      warnings.push(`${node.text}: enum kan ikke have operationer; de bevares ikke.`);
    const unknown = unknownStereotype(node);
    if (unknown)
      warnings.push(
        `${node.text}: stereotypen «${unknown}» kan ikke udtrykkes i kode og bevares ikke.`,
      );
  }
  const names = new Map(classes.map((n) => [n.id, nameAndParams(n.text).name] as const));
  return {
    warnings,
    classes: classes.map((node) => {
      const { name, typeParams } = nameAndParams(node.text);
      const b = bases.get(node.id) ?? { extends: [], implements: [] };
      const kind = kindOf(node);
      return {
        id: node.id,
        name,
        typeParams,
        kind,
        namespace: typeof node.data.namespace === 'string' ? node.data.namespace : '',
        module: typeof node.data.module === 'string' ? node.data.module : null,
        members: members.get(node.id) ?? [],
        enumValues: kind === 'enum' ? enumValuesOf(node) : [],
        extends: b.extends.map((id) => names.get(id) ?? id),
        implements: b.implements.map((id) => names.get(id) ?? id),
      };
    }),
  };
}

function enumValuesOf(node: DiagramNode): { name: string; value: string | null }[] {
  return strings(node.data.attributes).map((line) => {
    const [name = '', ...rest] = line.split('=');
    const value = rest.length > 0 ? rest.join('=').trim() : null;
    return { name: name.trim(), value };
  });
}
