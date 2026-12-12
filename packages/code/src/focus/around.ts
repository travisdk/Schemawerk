// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { typesByName } from '../by-name';
import type { CodeType } from '../model';
import { strongIds } from '../strong-ids';
import type { TypeIndex } from '../resolve';

/** Naboerne efter relationer: arv, implementering og typerne i felter og egenskaber, begge veje. */
function neighbors(types: ReadonlySet<CodeType>, index: TypeIndex) {
  const out = new Map<CodeType, Set<CodeType>>([...types].map((t) => [t, new Set()]));
  const ids = strongIds(index.types, typesByName(index.types));
  for (const type of types) {
    const texts = [
      ...type.bases,
      ...(type.implemented ?? []),
      ...type.members.filter((m) => m.kind === 'property' || m.kind === 'field').map((m) => m.type),
    ];
    for (const name of texts.flatMap((t) => t.match(/[A-Za-z_]\w*/g) ?? [])) {
      // Et stærkt typet id fører til entiteten, ikke kun til id-typen.
      const target = ids.get(name)?.entity ?? index.find(name, type);
      if (!target || target === type || !types.has(target)) continue;
      out.get(type)?.add(target);
      out.get(target)?.add(type);
    }
  }
  return out;
}

/** Typerne højst `depth` led fra startnavnene. */
export function around(
  selected: ReadonlySet<CodeType>,
  index: TypeIndex,
  names: readonly string[],
  depth: number,
): Set<CodeType> {
  const wanted = new Set(names.map((n) => n.toLowerCase()));
  const links = neighbors(selected, index);
  let edge = [...selected].filter((t) => wanted.has(t.name.toLowerCase()));
  const out = new Set(edge);
  for (let step = 0; step < depth && edge.length > 0; step++) {
    edge = edge.flatMap((t) => [...(links.get(t) ?? [])]).filter((t) => !out.has(t));
    for (const t of edge) out.add(t);
  }
  return out;
}
