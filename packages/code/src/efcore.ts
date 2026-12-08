// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  emptyAttribute,
  type Attribute,
  type ErModel,
  type ModelEntity,
  type ModelRelation,
} from '@schemawerk/diagram-er';
import { collectConfig, emptyConfig, type EntityConfig } from './efcore-config';
import type { EntityInfo, Env } from './efcore-env';
import { buildEntities, findEntities, rootOf } from './efcore-entities';
import {
  identityIndexes,
  identityJoinTables,
  identityOf,
  roleColumns,
  userColumns,
  type IdentityInfo,
} from './efcore-identity';
import { joinTable, keyColumns } from './efcore-join';
import { finishIndexes } from './efcore-indexes';
import { findLinks, type Link } from './efcore-links';
import { nullableResolver, type NullableResolver } from './efcore-nullable';
import { addColumns, buildLayout, type Layout, type Shared } from './efcore-tables';
import { attr, isDbContext } from './efcore-types';
import type { CodeType } from './model';
import { parseTypeExpr } from './type-text';

export interface EfResult {
  readonly model: ErModel;
  readonly warnings: string[];
}

export function hasDbContext(types: readonly CodeType[]): boolean {
  const byName = new Map(types.map((t) => [t.name, t]));
  return types.some((t) => t.kind === 'class' && isDbContext(t, byName));
}

/** Er nøglen et nøgleord (`Cascade`) uden navnerum? */
const behavior = (s: string | null) => (s ? (s.split('.').pop() ?? s) : undefined);

/** Navigationen er påkrævet: `[Required]`, `IsRequired()` eller en ikke-nullable reference i nullable-kontekst. */
function navRequired(l: Link, env: Env): boolean | null {
  if (l.required !== null) return l.required;
  const slot = l.dependent.slots.get(l.nav);
  if (!slot) return null;
  if (attr(slot.member, 'Required') || l.dependent.config.requiredNavs.has(l.nav)) return true;
  return env.nullable(slot.owner) && !parseTypeExpr(slot.type).nullable ? true : null;
}

/** Fremmednøglekolonnerne: eksisterende kolonner genbruges, manglende (skygge-egenskaber) oprettes. */
function foreignKeyColumns(
  l: Link,
  table: string,
  layout: Layout,
  required: boolean | null,
): string[] {
  const principalKeys = l.principalKey.length ? l.principalKey : rootOf(l.principal).keys;
  const keys = keyColumns(l.principal, layout, principalKeys.length ? principalKeys : ['Id']);
  const tph = l.dependent.parent !== null && layout.tableOf.get(rootOf(l.dependent)) === table;
  return l.fk.map((prop, i) => {
    const existing =
      layout.columnOf.get(`${l.dependent.name}.${prop}`) ??
      layout.columnOf.get(`${rootOf(l.dependent).name}.${prop}`);
    if (existing) return existing;
    const key = keys[i] ?? keys[0];
    const column: Attribute = {
      ...emptyAttribute(prop, key?.type ?? 'int'),
      nullable: required !== true,
    };
    addColumns(layout, table, [column], tph);
    layout.columnOf.set(`${l.dependent.name}.${prop}`, prop);
    return prop;
  });
}

function relationOf(
  l: Link,
  layout: Layout,
  shared: Shared,
  warnings: string[],
): ModelRelation | null {
  const source = layout.tableOf.get(l.dependent);
  const target = layout.tableOf.get(l.principal);
  if (!source || !target) {
    warnings.push(
      `Skipped relationship ${l.dependent.name} → ${l.principal.name}: the entity has no table of its own.`,
    );
    return null;
  }
  const required = navRequired(l, shared.env);
  const cols = foreignKeyColumns(l, source, layout, required);
  const attrs = layout.tables.get(source)?.columns ?? [];
  const isRequired =
    required ?? cols.every((c) => attrs.find((a) => a.name === c)?.nullable === false);
  const principalKeys = l.principalKey.length ? l.principalKey : rootOf(l.principal).keys;
  const references = keyColumns(
    l.principal,
    layout,
    principalKeys.length ? principalKeys : ['Id'],
  ).map((k) => k.name);
  const onDelete = behavior(l.onDelete);
  return {
    source,
    target,
    sourceCardinality: l.oneToOne ? 'zero-or-one' : 'zero-or-more',
    targetCardinality: isRequired ? 'one' : 'zero-or-one',
    identifying: cols.every((c) => attrs.find((a) => a.name === c)?.pk),
    label: '',
    ...(onDelete ? { onDelete } : {}),
    foreignKey: { side: 'source', columns: cols, references: references.slice(0, cols.length) },
  };
}

/** Relationer fra owned-typer med egen tabel og fra TPT-typer til deres basetabel. */
function structuralRelations(layout: Layout, shared: Shared): ModelRelation[] {
  const out: ModelRelation[] = [];
  for (const o of layout.ownedTables) {
    const target = layout.tableOf.get(o.owner);
    if (!target) continue;
    const keys = keyColumns(o.owner, layout, o.owner.keys.length ? o.owner.keys : ['Id']);
    const fk = o.fk.map((name, i) => ({
      ...emptyAttribute(name, keys[i]?.type ?? 'int'),
      pk: true,
      nullable: false,
    }));
    const extra =
      o.collection && !o.table.columns.some((c) => c.name === 'Id') && o.key.includes('Id')
        ? [{ ...emptyAttribute('Id', 'int'), pk: true, nullable: false }]
        : [];
    layout.tables.set(o.table.name, { ...o.table, columns: [] });
    addColumns(layout, o.table.name, [
      ...fk,
      ...extra,
      ...o.table.columns.map((c) =>
        o.key.includes(c.name) ? { ...c, pk: true, nullable: false } : c,
      ),
    ]);
    out.push({
      source: o.table.name,
      target,
      sourceCardinality: o.collection ? 'zero-or-more' : 'zero-or-one',
      targetCardinality: 'one',
      identifying: true,
      label: '',
      onDelete: 'Cascade',
      foreignKey: { side: 'source', columns: o.fk, references: keys.map((k) => k.name) },
    });
  }
  for (const e of shared.entities.values()) {
    const [source, target] = [
      layout.tableOf.get(e),
      e.parent ? layout.tableOf.get(e.parent) : null,
    ];
    if (!e.parent || !source || !target || source === target) continue;
    const keys = keyColumns(e.parent, layout, e.keys);
    out.push({
      source,
      target,
      sourceCardinality: 'zero-or-one',
      targetCardinality: 'one',
      identifying: true,
      label: '',
      foreignKey: {
        side: 'source',
        columns: keys.map((k) => k.name),
        references: keys.map((k) => k.name),
      },
    });
  }
  return out;
}

/** Navn → type; ved flere typer med samme navn (`Errors.Artist` og `Artist`) vinder den med flest egenskaber. */
function entityByName(types: readonly CodeType[]): Map<string, CodeType> {
  const score = (t: CodeType) => t.members.filter((m) => m.kind === 'property').length;
  const out = new Map<string, CodeType>();
  for (const t of types) {
    const old = out.get(t.name);
    if (!old || score(t) > score(old)) out.set(t.name, t);
  }
  return out;
}

const enumUnderlying = (t: CodeType) =>
  t.bases.find((b) => /^(u?(byte|short|int|long)|sbyte)$/.test(b)) ?? 'int';

export function createEnv(
  types: readonly CodeType[],
  warn: (s: string) => void,
  nullable: NullableResolver = nullableResolver(types, null),
): Env {
  return {
    byName: entityByName(types),
    enums: new Map(types.filter((t) => t.kind === 'enum').map((t) => [t.name, enumUnderlying(t)])),
    values: new Set(
      types.filter((t) => t.kind === 'enum' || t.kind === 'struct').map((t) => t.name),
    ),
    nullable: (type) => nullable.of(type),
    warn,
  };
}

/** Bygger ER-modellen af en EF Core-model i de indlæste typer. Null hvis der ikke er en DbContext. */
export function buildEfModel(
  types: readonly CodeType[],
  title: string,
  nullable?: NullableResolver,
): EfResult | null {
  if (!hasDbContext(types)) return null;
  const warnings: string[] = [];
  const env = createEnv(types, (s) => warnings.push(s), nullable);
  const configs = collectConfig(types, env.warn);
  const { sets, names, embedded } = findEntities(types, env, configs);
  const identity = identityOf(types, env);
  nameIdentityTables(identity, configs);
  const entities = buildEntities(names, env, configs, sets);
  const shared: Shared = { env, entities, embedded };
  const layout = buildLayout(shared);
  const { links, manyToMany } = findLinks(shared, warnings);
  const relations = links.flatMap((l) => relationOf(l, layout, shared, warnings) ?? []);
  relations.push(...structuralRelations(layout, shared));
  for (const m of manyToMany) {
    const join = joinTable(m, layout, shared);
    if (join) relations.push(...join.relations);
  }
  const joinTypes = new Set(manyToMany.flatMap((m) => m.join?.type ?? []));
  if (identity) addIdentity(layout, identity.key, relations);
  const out: ModelEntity[] = [...layout.tables.values()].map((t) => ({
    name: t.name,
    attributes: t.columns,
    ...(t.indexes.length > 0 ? { indexes: t.indexes } : {}),
  }));
  const keyed = markJoinKeys(layout, shared, joinTypes, relations);
  const model = finishIndexes({ title, entities: out, relations: dedupe(keyed) });
  return { model, warnings };
}

/**
 * En koblingsklasse (`UsingEntity<Joined>()`) uden egen nøgle får som i EF Core en sammensat nøgle af de to
 * fremmednøgler; relationerne til den bliver dermed identificerende.
 */
function markJoinKeys(
  layout: Layout,
  shared: Shared,
  joinTypes: ReadonlySet<string>,
  relations: readonly ModelRelation[],
): ModelRelation[] {
  const joined = new Set<string>();
  for (const name of joinTypes) {
    const info = shared.entities.get(name);
    const table = info && layout.tableOf.get(info);
    const columns = table ? layout.tables.get(table)?.columns : undefined;
    if (!table || !columns || columns.some((c) => c.pk)) continue;
    const fks = relations.filter((r) => r.source === table && r.foreignKey?.side === 'source');
    const names = new Set(fks.flatMap((r) => r.foreignKey?.columns ?? []));
    columns.forEach((c, i) => {
      if (names.has(c.name)) columns[i] = { ...c, pk: true, nullable: false };
    });
    joined.add(table);
  }
  return relations.map((r) => (joined.has(r.source) ? { ...r, identifying: true } : r));
}

/** Brugerklassen og rolleklassen i en IdentityDbContext hedder AspNetUsers og AspNetRoles. */
function nameIdentityTables(
  identity: IdentityInfo | null,
  configs: Map<string, EntityConfig>,
): void {
  for (const [type, table] of [
    [identity?.user, 'AspNetUsers'],
    [identity?.role, 'AspNetRoles'],
  ] as const) {
    if (!type) continue;
    const config = configs.get(type) ?? emptyConfig();
    configs.set(type, config);
    config.table ??= table;
  }
}

/** Identitetens standardtabeller; en ApplicationUser/-Role får standardkolonnerne foran sine egne. */
function addIdentity(layout: Layout, key: string, relations: ModelRelation[]): void {
  for (const [table, base] of [
    ['AspNetUsers', userColumns(key)],
    ['AspNetRoles', roleColumns(key)],
  ] as const) {
    const own = layout.tables.get(table)?.columns ?? [];
    const merged = [...base, ...own.filter((c) => !base.some((b) => b.name === c.name))];
    const indexes = [...(layout.tables.get(table)?.indexes ?? []), ...identityIndexes(table)];
    layout.tables.set(table, { name: table, columns: merged, indexes, owner: null });
  }
  const extra = identityJoinTables(key);
  for (const t of extra.tables) layout.tables.set(t.name, { ...t, indexes: [], owner: null });
  relations.push(...extra.relations);
}

/** Samme relation to gange (to navigationer for samme fremmednøgle) vises kun én gang. */
function dedupe(relations: readonly ModelRelation[]): ModelRelation[] {
  const seen = new Set<string>();
  return relations.filter((r) => {
    const key = `${r.source}|${r.target}|${r.foreignKey?.columns.join(',')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type { EntityInfo };
