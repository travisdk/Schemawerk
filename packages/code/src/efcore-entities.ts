// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { emptyConfig, type EntityConfig } from './efcore-config';
import { ancestors, slotsOf, type EntityInfo, type Env, type Slot } from './efcore-env';
import { attr, isDbContext } from './efcore-types';
import type { CodeType } from './model';
import { elementOf, parseTypeExpr, unwrapNullable } from './type-text';

const isClassLike = (t: CodeType | undefined): t is CodeType =>
  t !== undefined && (t.kind === 'class' || t.kind === 'record');

/** Elementtypens navn: `List<Item>?` → Item, `Item?` → Item. */
export const targetOf = (type: string) => {
  const expr = unwrapNullable(parseTypeExpr(type));
  const element = elementOf(expr);
  return { name: (element ?? expr).name, collection: element !== null };
};

/** `DbSet<T>`-medlemmerne i alle kontekster: entitet → DbSet-navn. */
function dbSets(types: readonly CodeType[], env: Env): Map<string, string> {
  const sets = new Map<string, string>();
  for (const ctx of types.filter((t) => isDbContext(t, env.byName)))
    for (const m of ctx.members) {
      const expr = parseTypeExpr(m.type);
      const arg = expr.name === 'DbSet' ? expr.args[0] : undefined;
      if (arg) sets.set(arg.name, m.name);
    }
  return sets;
}

/** `IdentityDbContext<TUser, …>`: kontekstens generiske argumenter der er klasser i kildekoden. */
function identityTypes(types: readonly CodeType[], env: Env): string[] {
  const out: string[] = [];
  for (const ctx of types.filter((t) => isDbContext(t, env.byName)))
    for (const b of ctx.bases) {
      const expr = parseTypeExpr(b);
      if (/^Identity\w*DbContext$/.test(expr.name))
        out.push(...expr.args.map((a) => a.name).filter((n) => isClassLike(env.byName.get(n))));
    }
  return out;
}

/** Typer der er owned eller komplekse, og derfor ikke entiteter i sig selv. */
export type EmbeddedKinds = ReadonlyMap<string, 'owned' | 'complex'>;

export function embeddedTypes(
  configs: ReadonlyMap<string, EntityConfig>,
  env: Env,
  sets: ReadonlyMap<string, string>,
): Map<string, 'owned' | 'complex'> {
  const out = new Map<string, 'owned' | 'complex'>();
  const walk = (config: EntityConfig, owner: CodeType | undefined) => {
    for (const [list, kind] of [
      [config.owned, 'owned'],
      [config.complex, 'complex'],
    ] as const)
      for (const o of list) {
        const type = o.type ?? targetOfMember(owner, o.nav, env);
        if (type) out.set(type, kind);
        walk(o.config, type ? env.byName.get(type) : undefined);
      }
  };
  for (const [name, config] of configs) walk(config, env.byName.get(name));
  for (const t of env.byName.values()) {
    if (attr(t, 'Owned')) out.set(t.name, 'owned');
    if (attr(t, 'ComplexType')) out.set(t.name, 'complex');
  }
  for (const name of sets.keys()) out.delete(name);
  return out;
}

function targetOfMember(owner: CodeType | undefined, nav: string, env: Env): string | null {
  const slot = owner ? slotsOf(owner, env, new Set()).get(nav) : undefined;
  return slot ? targetOf(slot.type).name : null;
}

/** Entiteter: DbSet-typerne, konfigurerede typer og alt der kan nås via navigationer. */
export function findEntities(
  types: readonly CodeType[],
  env: Env,
  configs: ReadonlyMap<string, EntityConfig>,
): { sets: Map<string, string>; names: string[]; embedded: EmbeddedKinds } {
  const sets = dbSets(types, env);
  const embedded = embeddedTypes(configs, env, sets);
  const wanted = new Set<string>(
    [...sets.keys(), ...configs.keys(), ...identityTypes(types, env)].filter(
      (n) => isClassLike(env.byName.get(n)) && !embedded.has(n) && !env.ids.has(n),
    ),
  );
  const queue = [...wanted];
  while (queue.length > 0) {
    const type = env.byName.get(queue.pop() ?? '');
    if (!type) continue;
    for (const slot of slotsOf(type, env, new Set()).values()) {
      if (slot.member.kind !== 'property' || !isNavCandidate(slot)) continue;
      if (configs.get(type.name)?.ignored.has(slot.name)) continue;
      const { name } = targetOf(slot.type);
      const target = env.byName.get(name);
      if (
        isClassLike(target) &&
        !attr(target, 'NotMapped') &&
        !wanted.has(name) &&
        !embedded.has(name) &&
        !env.ids.has(name) &&
        !isDbContext(target, env.byName)
      ) {
        wanted.add(name);
        queue.push(name);
      }
    }
  }
  return { sets, names: [...wanted], embedded };
}

/** EF finder navigationer af sig selv hvis de kan skrives, eller er samlinger. */
const isNavCandidate = (s: Slot) =>
  s.member.visibility === 'public' &&
  !attr(s.member, 'NotMapped') &&
  (s.member.writable || targetOf(s.type).collection);

/** Opretter entiteterne med medlemmer og indbyrdes arv (nærmeste entitets-forfader er forælderen). */
export function buildEntities(
  names: readonly string[],
  env: Env,
  configs: ReadonlyMap<string, EntityConfig>,
  sets: ReadonlyMap<string, string>,
): Map<string, EntityInfo> {
  const nameSet = new Set(names);
  const out = new Map<string, EntityInfo>();
  for (const name of names) {
    const type = env.byName.get(name);
    if (!type) continue;
    const config = configs.get(name) ?? emptyConfig();
    const tableAttr = attr(type, 'Table')?.args[0];
    addAttributeIndexes(type, config);
    out.set(name, {
      name,
      type,
      config,
      parent: null,
      children: [],
      slots: slotsOf(type, env, nameSet.has(name) ? parentNames(type, env, nameSet) : new Set()),
      keys: [],
      table: config.table ?? tableAttr ?? sets.get(name) ?? name,
    });
  }
  for (const e of out.values()) {
    const parentName = e.config.baseType
      ? e.config.baseType.split('.').pop()
      : ancestors(e.type, env).find((a) => nameSet.has(a.type.name))?.type.name;
    const parent = parentName ? out.get(parentName) : undefined;
    if (parent && parent !== e) {
      e.parent = parent;
      parent.children.push(e);
    }
  }
  return out;
}

/** Navnene på de forfædre der selv er entiteter; deres medlemmer hører til forælderens tabel. */
const parentNames = (type: CodeType, env: Env, names: ReadonlySet<string>) =>
  new Set(
    ancestors(type, env)
      .filter((a) => names.has(a.type.name))
      .map((a) => a.type.name),
  );

export const rootOf = (e: EntityInfo): EntityInfo => (e.parent ? rootOf(e.parent) : e);

export function descendants(e: EntityInfo): EntityInfo[] {
  return e.children.flatMap((c) => [c, ...descendants(c)]);
}

/** Arvestrategien for et hierarki: valgt på roden, ellers TPT hvis en afledt type har sin egen tabel. */
export function strategyOf(root: EntityInfo): 'tph' | 'tpt' | 'tpc' {
  if (root.config.mapping) return root.config.mapping;
  const own = descendants(root).some((d) => d.config.table && d.config.table !== root.table);
  return own ? 'tpt' : 'tph';
}

/** `[Index(nameof(A), nameof(B), IsUnique = true, Name = "IX")]` på klassen: et indeks pr. attribut. */
function addAttributeIndexes(type: CodeType, config: EntityConfig): void {
  for (const a of type.attributes.filter(
    (x) => x.name === 'Index' || x.name === 'IndexAttribute',
  )) {
    const props = a.args.filter((x) => !x.includes('='));
    const named = (key: string) =>
      a.args
        .find((x) => x.toLowerCase().startsWith(`${key.toLowerCase()}=`))
        ?.slice(key.length + 1);
    if (props.length > 0)
      config.indexes.push({
        props,
        unique: named('IsUnique')?.toLowerCase() === 'true',
        filter: null,
        name: named('Name') ?? null,
      });
  }
}
