// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { emptyAttribute, type Attribute } from '@schemawerk/diagram-er';
import type { EntityConfig, OwnedConfig } from './efcore-config';
import { slotsOf, type EntityInfo, type Env, type Slot } from './efcore-env';
import { descendants, rootOf, strategyOf, type EmbeddedKinds } from './efcore-entities';
import { classify, columnFor } from './efcore-columns';
import { attr } from './efcore-types';

/** En tabel i resultatet; owned-typer med egen tabel har ingen entitet, men en ejer. */
export interface TableDef {
  readonly name: string;
  readonly columns: Attribute[];
  readonly owner: EntityInfo | null;
}

/** En owned type med egen tabel (`OwnsMany`, eller `OwnsOne` med `ToTable`). */
export interface OwnedTable {
  readonly table: TableDef;
  readonly owner: EntityInfo;
  readonly collection: boolean;
  readonly key: string[];
  readonly fk: string[];
}

export interface Layout {
  readonly tables: Map<string, TableDef>;
  /** Tabellen en entitets data ligger i (null for en abstrakt TPC-type). */
  readonly tableOf: Map<EntityInfo, string | null>;
  /** `Entitet.Egenskab` → kolonnenavn. */
  readonly columnOf: Map<string, string>;
  readonly ownedTables: OwnedTable[];
}

export interface Shared {
  readonly env: Env;
  readonly entities: ReadonlyMap<string, EntityInfo>;
  readonly embedded: EmbeddedKinds;
}

/** Primærnøglens egenskaber: HasKey, `[PrimaryKey]`, `[Key]`, ellers `Id` eller `<Type>Id`. */
export function keysOf(e: EntityInfo, scalars: readonly Slot[]): string[] {
  if (e.config.noKey || attr(e.type, 'Keyless')) return [];
  if (e.config.keys) return e.config.keys;
  const fromClass = attr(e.type, 'PrimaryKey')?.args.filter((a) => !a.includes('='));
  if (fromClass?.length) return [...fromClass];
  const marked = scalars.filter((s) => attr(s.member, 'Key')).map((s) => s.name);
  if (marked.length) return marked;
  const wanted = ['id', `${e.name}id`.toLowerCase()];
  const found = wanted.map((w) => scalars.find((s) => s.name.toLowerCase() === w)).find(Boolean);
  return found ? [found.name] : [];
}

/** Egenskabernes kolonner, med owned og komplekse typer lagt ud som kolonner med præfiks. */
function flatten(
  slots: ReadonlyMap<string, Slot>,
  config: EntityConfig,
  prefix: string,
  keys: readonly string[],
  ctx: { shared: Shared; entity: EntityInfo; layout: Layout; keyHolder: boolean },
): Attribute[] {
  const { shared, entity, layout } = ctx;
  const parts = classify(slots, config, new Set(shared.entities.keys()), shared.embedded);
  const out = parts.scalars.map((s) => columnFor(s, config, shared.env, prefix, keys));
  if (prefix === '' && ctx.keyHolder)
    for (const s of parts.scalars)
      layout.columnOf.set(
        `${entity.name}.${s.name}`,
        out[parts.scalars.indexOf(s)]?.name ?? s.name,
      );
  for (const { slot, owned } of parts.complex) out.push(...nested(slot, owned, prefix, ctx));
  for (const { slot, owned } of parts.owned) {
    const separate = owned.collection || owned.config.table !== undefined;
    if (separate) addOwnedTable(slot, owned, ctx);
    else out.push(...nested(slot, owned, prefix, ctx));
  }
  return out;
}

function nested(
  slot: Slot,
  owned: OwnedConfig,
  prefix: string,
  ctx: Parameters<typeof flatten>[4],
): Attribute[] {
  const type = ctx.shared.env.byName.get(owned.type ?? targetName(slot));
  if (!type) return [];
  const inner = slotsOf(type, ctx.shared.env, new Set());
  return flatten(inner, owned.config, `${prefix}${slot.name}_`, [], { ...ctx, keyHolder: false });
}

const targetName = (slot: Slot) => slot.type.replace(/[?[\]]/g, '').replace(/^.*<(.*)>$/, '$1');

function addOwnedTable(slot: Slot, owned: OwnedConfig, ctx: Parameters<typeof flatten>[4]) {
  const { entity, layout, shared } = ctx;
  const type = shared.env.byName.get(owned.type ?? targetName(slot));
  if (!type) return;
  const inner = slotsOf(type, shared.env, new Set());
  const own = owned.config.keys ?? [];
  const columns = flatten(inner, owned.config, '', own, { ...ctx, keyHolder: false });
  const fkNames = (owned.config.ownerKey ?? entity.keys.map((k) => `${entity.name}${k}`)).slice();
  const name = owned.config.table ?? `${entity.name}_${slot.name}`;
  const key = owned.collection && own.length === 0 ? [...fkNames, 'Id'] : [...fkNames, ...own];
  const table: TableDef = { name, columns, owner: entity };
  layout.ownedTables.push({ table, owner: entity, collection: owned.collection, key, fk: fkNames });
}

/** Tilføjer kolonner til en tabel; en kolonne der allerede findes (tabeldeling, TPH) springes over. */
export function addColumns(
  layout: Layout,
  name: string,
  columns: readonly Attribute[],
  nullable = false,
) {
  const table = layout.tables.get(name) ?? { name, columns: [], owner: null };
  layout.tables.set(name, table);
  for (const c of columns)
    if (!table.columns.some((x) => x.name.toLowerCase() === c.name.toLowerCase()))
      table.columns.push(nullable && !c.pk ? { ...c, nullable: true } : c);
}

/** Kolonnerne for en entitets egne medlemmer (uden arvede fra entitets-forældre). */
export function ownColumns(e: EntityInfo, shared: Shared, layout: Layout): Attribute[] {
  return flatten(e.slots, e.config, '', e.keys, { shared, entity: e, layout, keyHolder: true });
}

function discriminator(root: EntityInfo): Attribute {
  const d = root.config.discriminator;
  const type = d?.type && /int|long|short|byte/.test(d.type) ? 'int' : 'text';
  return { ...emptyAttribute(d?.column ?? 'Discriminator', type), nullable: false };
}

/** Fordeler entiteterne på tabeller efter arvestrategien: TPH, TPT eller TPC. */
export function buildLayout(shared: Shared): Layout {
  const layout: Layout = {
    tables: new Map(),
    tableOf: new Map(),
    columnOf: new Map(),
    ownedTables: [],
  };
  const all = [...shared.entities.values()];
  for (const e of all) e.keys = e.parent ? [] : keysOf(e, scalarsOf(e, shared));
  for (const e of all) if (e.parent) e.keys = rootOf(e).keys;
  const cols = new Map(all.map((e) => [e, ownColumns(e, shared, layout)]));
  for (const root of all.filter((e) => !e.parent)) {
    const members = [root, ...descendants(root)];
    const strategy = members.length > 1 ? strategyOf(root) : 'tph';
    if (strategy === 'tph') placeTph(root, members, cols, layout);
    else placeSeparate(root, members, cols, layout, strategy === 'tpc');
  }
  return layout;
}

function scalarsOf(e: EntityInfo, shared: Shared): Slot[] {
  return classify(e.slots, e.config, new Set(shared.entities.keys()), shared.embedded).scalars;
}

function placeTph(
  root: EntityInfo,
  members: EntityInfo[],
  cols: Map<EntityInfo, Attribute[]>,
  layout: Layout,
) {
  for (const m of members) {
    layout.tableOf.set(m, root.table);
    addColumns(layout, root.table, cols.get(m) ?? [], m !== root);
  }
  if (members.length > 1) addColumns(layout, root.table, [discriminator(root)]);
}

function placeSeparate(
  root: EntityInfo,
  members: EntityInfo[],
  cols: Map<EntityInfo, Attribute[]>,
  layout: Layout,
  tpc: boolean,
) {
  const rootKeys = (cols.get(root) ?? []).filter((c) => c.pk);
  for (const m of members) {
    if (tpc && m.type.isAbstract) {
      layout.tableOf.set(m, null);
      continue;
    }
    layout.tableOf.set(m, m.table);
    const inherited = tpc
      ? chain(m)
          .slice(1)
          .flatMap((p) => cols.get(p) ?? [])
      : [];
    const own = cols.get(m) ?? [];
    const keyed = !tpc && m.parent ? [...rootKeys, ...own.filter((c) => !c.pk)] : own;
    addColumns(layout, m.table, [
      ...inherited.filter((c) => c.pk),
      ...keyed,
      ...inherited.filter((c) => !c.pk),
    ]);
  }
}

/** Entiteten og dens forældre, nærmeste først (rod sidst). */
const chain = (e: EntityInfo): EntityInfo[] => (e.parent ? [e, ...chain(e.parent)] : [e]);
