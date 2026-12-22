// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { allMembers, baseClasses } from './inherit';
import type { CodeMember, CodeType } from './model';
import { resolveBases, type ResolvedBase, type TypeIndex } from './resolve';
import { elementOf, parseTypeExpr, unwrapNullable } from './type-text';

/** Hvad klassediagrammet viser af typerne: som skrevet, eller med nedarvede medlemmer foldet ind. */
export interface ClassView {
  readonly types: readonly CodeType[];
  membersOf(type: CodeType): readonly CodeMember[];
  basesOf(type: CodeType): ResolvedBase[];
}

export const plainView = (types: readonly CodeType[], index: TypeIndex): ClassView => ({
  types,
  membersOf: (t) => t.members,
  basesOf: (t) => resolveBases(t, index),
});

/** Tekniske baseklasser; en konkret overtype (`Customer : Person`) er en del af modellen og bliver. */
const TECHNICAL = /^(Base[A-Z]\w*|\w*Base|Entity|AggregateRoot|ValueObject)$/;
const foldable = (t: CodeType) =>
  (t.kind === 'class' || t.kind === 'record') && (t.isAbstract || TECHNICAL.test(t.name));

/** Navnene på de typer medlemmerne peger på. */
const referenced = (members: readonly CodeMember[]) =>
  members.map((m) => {
    const expr = unwrapNullable(parseTypeExpr(m.type));
    return (elementOf(expr) ?? expr).name;
  });

export function foldedView(
  types: readonly CodeType[],
  index: TypeIndex,
  byName: ReadonlyMap<string, CodeType>,
): ClassView {
  const membersOf = (t: CodeType) => allMembers(t, byName, (base) => !foldable(base));
  const folded = new Set<CodeType>();
  for (const type of types)
    for (const base of baseClasses(type, byName)) {
      if (!foldable(base)) break;
      folded.add(base);
    }
  const used = new Set(
    types.filter((t) => !folded.has(t)).flatMap((t) => referenced(membersOf(t))),
  );
  const gone = new Set([...folded].filter((t) => !used.has(t.name)));
  // En foldet base forsvinder; det den selv arvede og implementerede, overtages af den afledte.
  const basesOf = (t: CodeType): ResolvedBase[] =>
    resolveBases(t, index).flatMap((b) =>
      b.target && gone.has(b.target) && b.target !== t ? basesOf(b.target) : [b],
    );
  return { types: types.filter((t) => !gone.has(t)), membersOf, basesOf };
}
