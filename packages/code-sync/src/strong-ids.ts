// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { allMembers, baseClasses } from './inherit';
import type { CodeMember, CodeType } from './model';
import { elementOf, parseTypeExpr, unwrapNullable } from './type-text';

/**
 * Stærkt typede id'er (DDD): en type der kun omslutter en nøgleværdi (`record struct ArtistId(Guid Value)`)
 * og er en entitets id. En egenskab af den type et andet sted er så en reference til entiteten, også uden
 * en navigation.
 */

export interface StrongId {
  readonly type: CodeType;
  /** Den omsluttede type, fx `Guid`. */
  readonly underlying: string;
  readonly entity: CodeType;
}

export type StrongIds = ReadonlyMap<string, StrongId>;

const KEY_TYPES = new Set([
  'Guid', 'int', 'Int32', 'long', 'Int64', 'short', 'uint', 'ulong', 'string', 'String', 'Ulid',
]); // prettier-ignore

const isData = (m: CodeMember) =>
  (m.kind === 'property' || m.kind === 'field') && !m.isStatic && m.visibility === 'public';

/** Den omsluttede type, hvis typen har form som et id: præcis én nøgleværdi og ellers kun flag. */
function wrapped(type: CodeType, byName: ReadonlyMap<string, CodeType>): string | null {
  const shaped =
    type.language === 'csharp' &&
    (type.kind === 'record' || type.kind === 'struct' || type.kind === 'class') &&
    !type.isAbstract &&
    type.typeParams.length === 0;
  if (!shaped) return null;
  const data = allMembers(type, byName).filter(isData);
  const keys = data.filter((m) => KEY_TYPES.has(m.type));
  const only = keys.length === 1 && data.every((m) => m === keys[0] || m.type === 'bool');
  return only ? (keys[0]?.type ?? null) : null;
}

/** Typerne der har en `Id` (eller `<Navn>Id`) af hver id-type, også arvet. */
function usedAsId(
  entities: readonly CodeType[],
  shapes: ReadonlyMap<string, unknown>,
  byName: ReadonlyMap<string, CodeType>,
): Map<string, CodeType[]> {
  const out = new Map<string, CodeType[]>();
  for (const entity of entities)
    for (const m of allMembers(entity, byName)) {
      if (!isData(m) || (m.name !== 'Id' && m.name !== `${entity.name}Id`)) continue;
      const expr = unwrapNullable(parseTypeExpr(m.type));
      if (shapes.has(expr.name) && !elementOf(expr))
        out.set(expr.name, [...(out.get(expr.name) ?? []), entity]);
    }
  return out;
}

export function strongIds(
  types: readonly CodeType[],
  byName: ReadonlyMap<string, CodeType>,
): StrongIds {
  const shapes = new Map<string, { type: CodeType; underlying: string }>();
  for (const type of byName.values()) {
    const underlying = wrapped(type, byName);
    if (underlying) shapes.set(type.name, { type, underlying });
  }
  const entities = types.filter(
    (t) => (t.kind === 'class' || t.kind === 'record') && !shapes.has(t.name),
  );
  const used = usedAsId(entities, shapes, byName);
  const out = new Map<string, StrongId>();
  for (const [name, shape] of shapes) {
    const users = used.get(name) ?? [];
    const named = name.endsWith('Id') ? name.slice(0, -2) : '';
    const byUse =
      users.find((u) => u.name === named) ??
      users.find((u) => !baseClasses(u, byName).some((b) => users.includes(b)));
    // Uden brug som `Id` afgør navnet: `CustomerId` hører til `Customer`.
    const match = byName.get(named);
    const entity = byUse ?? (match && entities.includes(match) ? match : undefined);
    if (entity) out.set(name, { ...shape, entity });
  }
  return out;
}
