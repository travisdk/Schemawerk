// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { multiplicityOf, type Association, type Multiplicity } from './associations';
import { sameLineage } from './inherit';
import type { CodeMember, CodeType } from './model';
import type { StrongIds } from './strong-ids';

/** Referencer via id i et klassediagram: en egenskab af en anden entitets id-type. */
export interface IdReference {
  readonly owner: CodeType;
  readonly target: CodeType;
  readonly member: CodeMember;
  readonly multiplicity: Multiplicity;
}

export function idReferenceOf(
  owner: CodeType,
  member: CodeMember,
  ids: StrongIds,
  shown: ReadonlySet<CodeType>,
  byName: ReadonlyMap<string, CodeType>,
): IdReference | null {
  if (member.kind !== 'property' && member.kind !== 'field') return null;
  const { target: name, multiplicity } = multiplicityOf(member);
  const target = ids.get(name)?.entity;
  if (!target || !shown.has(target)) return null;
  // Typens egen id er ingen reference; `ParentId` til samme type er.
  const own = [`Id`, `${owner.name}Id`, `${target.name}Id`].includes(member.name);
  if (own && sameLineage(owner, target, byName)) return null;
  return { owner, target, member, multiplicity };
}

/** Har klassen allerede en navigation for samme reference, vises kun navigationen. */
export function withoutNavigated(
  references: readonly IdReference[],
  associations: readonly Association[],
): IdReference[] {
  return references.filter(
    (r) =>
      !associations.some(
        (a) =>
          a.owner === r.owner &&
          a.target === r.target &&
          (`${a.member.name}Id` === r.member.name || r.member.name === `${r.target.name}Id`),
      ),
  );
}

/** Felterne der kun er fremmednøglen til en navigation (`CustomerId` ved siden af `Customer Customer`). */
export function foreignKeys(
  members: readonly CodeMember[],
  associations: readonly Association[],
): ReadonlySet<CodeMember> {
  const names = new Set(
    associations.flatMap((a) =>
      [`${a.member.name}Id`, `${a.target.name}Id`].map((n) => n.toLowerCase()),
    ),
  );
  return new Set(
    members.filter(
      (m) =>
        (m.kind === 'property' || m.kind === 'field') &&
        names.has(m.name.toLowerCase()) &&
        !associations.some((a) => a.member === m),
    ),
  );
}
