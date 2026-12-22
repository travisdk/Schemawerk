// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeMember, CodeType } from './model';
import type { TypeIndex } from './resolve';
import { elementOf, parseTypeExpr, unwrapNullable } from './type-text';

export type Multiplicity = '1' | '0..1' | '0..*' | '1..*';

export interface Association {
  readonly owner: CodeType;
  readonly target: CodeType;
  readonly member: CodeMember;
  readonly multiplicity: Multiplicity;
  /** `composition` eller `aggregation`, hvis medlemmet er mærket med `@uml`. */
  readonly relation: string | null;
}

const CLASS_LIKE = new Set(['class', 'interface', 'record', 'struct']);

/** [T, ...T[]] er TypeScripts «mindst ét». */
const NON_EMPTY_TUPLE = /^\[\s*([\w.<>]+)\s*,\s*\.\.\.\s*\1\s*\[\]\s*\]$/;

export function multiplicityOf(member: CodeMember): { target: string; multiplicity: Multiplicity } {
  const tuple = NON_EMPTY_TUPLE.exec(member.type.trim());
  if (tuple?.[1]) return { target: tuple[1], multiplicity: '1..*' };
  const type = parseTypeExpr(member.type);
  const element = elementOf(unwrapNullable(type));
  if (element) {
    const atLeastOne = member.attributes.some((a) => a.name === 'MinLength' && a.args[0] === '1');
    return { target: element.name, multiplicity: atLeastOne ? '1..*' : '0..*' };
  }
  return { target: type.name, multiplicity: type.nullable ? '0..1' : '1' };
}

/** Er medlemmet en navigation til en anden indlæst type? Så er det en association, ikke en attribut. */
export function associationOf(
  owner: CodeType,
  member: CodeMember,
  index: TypeIndex,
): Association | null {
  if (member.kind !== 'property' && member.kind !== 'field') return null;
  const { target: name, multiplicity } = multiplicityOf(member);
  const target = index.find(name, owner);
  if (!target || !CLASS_LIKE.has(target.kind)) return null;
  const relation = member.tags.find((t) => t === 'composition' || t === 'aggregation') ?? null;
  return { owner, target, member, multiplicity, relation };
}
