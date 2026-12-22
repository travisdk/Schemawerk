// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { collectConfig } from '../efcore-config';
import { findEntities } from '../efcore-entities';
import { createEnv, hasDbContext } from '../efcore';
import type { CodeType } from '../model';
import type { TypeIndex } from '../resolve';

export interface Candidate {
  readonly type: CodeType;
  readonly project: string;
  readonly domain: boolean;
}

/**
 * Ved flere typer med samme navn (fx `Address` både i domænet og i en klientapp) beholdes dem i
 * domænet, ellers dem i et projekt med en DbContext.
 */
export function preferred(candidates: readonly Candidate[]): CodeType[] {
  const contexts = new Set(candidates.filter((c) => hasDbContext([c.type])).map((c) => c.project));
  const rank = (c: Candidate) => (c.domain ? 2 : contexts.has(c.project) ? 1 : 0);
  const best = new Map<string, number>();
  for (const c of candidates) best.set(c.type.name, Math.max(best.get(c.type.name) ?? 0, rank(c)));
  return candidates.filter((c) => rank(c) === best.get(c.type.name)).map((c) => c.type);
}

/** Typerne i EF Core-modellen (entiteter, owned og komplekse typer, koblingsklasser og deres enums). */
export function efTypes(types: readonly CodeType[]): Set<CodeType> | null {
  const csharp = types.filter((t) => t.language === 'csharp');
  if (!hasDbContext(csharp)) return null;
  const ignore = () => undefined;
  const env = createEnv(csharp, ignore);
  const found = findEntities(csharp, env, collectConfig(csharp, ignore));
  const out = new Set<CodeType>();
  for (const name of [...found.names, ...found.embedded.keys()]) {
    const type = env.byName.get(name);
    if (type) out.add(type);
  }
  for (const type of [...out])
    for (const name of referencedNames(type)) {
      const target = env.byName.get(name);
      if (target?.kind === 'enum') out.add(target);
    }
  return out;
}

/** Navnene i felternes og egenskabernes typer (`List<Gig>?` → List, Gig). */
function referencedNames(type: CodeType): string[] {
  return type.members
    .filter((m) => (m.kind === 'property' || m.kind === 'field') && !m.isStatic)
    .flatMap((m) => m.type.match(/[A-Za-z_]\w*/g) ?? []);
}

/** Enums som typerne bruger, også i metoders returtyper og parametre. */
export function usedEnums(
  types: ReadonlySet<CodeType>,
  index: TypeIndex,
  allowed: (type: CodeType) => boolean,
): CodeType[] {
  return [...types].flatMap((type) =>
    type.members
      .flatMap((m) => [m.type, ...m.params.map((p) => p.type)])
      .flatMap((text) => text.match(/[A-Za-z_]\w*/g) ?? [])
      .flatMap((name) => {
        const target = index.find(name, type);
        return target?.kind === 'enum' && allowed(target) ? [target] : [];
      }),
  );
}

/** Kernen og alt den henviser til gennem egenskaber og basetyper, så længe `allowed` siger ja. */
export function withReferences(
  core: ReadonlySet<CodeType>,
  index: TypeIndex,
  allowed: (type: CodeType) => boolean,
): Set<CodeType> {
  const out = new Set(core);
  const queue = [...core];
  while (queue.length > 0) {
    const type = queue.pop() as CodeType;
    const bases = type.bases.flatMap((b) => b.match(/[A-Za-z_]\w*/g) ?? []);
    for (const name of [...referencedNames(type), ...bases]) {
      const target = index.find(name, type);
      if (!target || out.has(target) || !allowed(target)) continue;
      // Ved flere typer med samme navn (`Errors.Location` og `Location`) er den i kernen den rigtige.
      if ([...out].some((t) => t.name === target.name)) continue;
      out.add(target);
      queue.push(target);
    }
  }
  return out;
}
