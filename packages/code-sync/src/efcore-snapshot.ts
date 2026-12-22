// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  emptyAttribute,
  type Attribute,
  type EntityIndex,
  type ErModel,
  type ModelRelation,
} from '@schemawerk/diagram-er';
import { applyChain } from './efcore-chain';
import { emptyConfig, type EntityConfig, type OwnedConfig } from './efcore-config';
import { typeOfProperty } from './efcore-column-types';
import { addIndexes, finishIndexes, indexesOf } from './efcore-indexes';
import type { EfResult } from './efcore';
import type { Env } from './efcore-env';
import { isValueType } from './efcore-types';
import type { CodeType } from './model';
import { parseTypeExpr } from './type-text';

/** ER-model af en `ModelSnapshot`: EF Cores færdigberegnede model, læst uden at kende entitetsklasserne. */

const short = (name: string) => name.split('.').pop() ?? name;

export const hasModelSnapshot = (types: readonly CodeType[]) =>
  types.some((t) => t.snapshot.length > 0);

interface Table {
  readonly name: string;
  readonly columns: Attribute[];
  readonly indexes: EntityIndex[];
}

interface Built {
  readonly tables: Map<string, Table>;
  readonly relations: ModelRelation[];
}

function column(
  prop: string,
  cfg: EntityConfig,
  env: Env,
  prefix: string,
  keys: readonly string[],
): Attribute {
  const c = cfg.properties.get(prop) ?? {};
  const type = c.shadowType ?? 'string';
  const pk = keys.includes(prop);
  const required = c.required ?? (isValueType(type, env.values) && !parseTypeExpr(type).nullable);
  return {
    ...emptyAttribute(c.columnName ?? `${prefix}${prop}`, typeOfProperty(type, c, null, env)),
    pk,
    nullable: !pk && !required,
    default: c.defaultValue ?? null,
  };
}

/** Egenskaberne som kolonner; owned og komplekse typer i samme tabel lægges ud med præfiks. */
function columnsOf(
  cfg: EntityConfig,
  env: Env,
  prefix: string,
  skip: ReadonlySet<string>,
  built: Built,
  owner: string,
  indexes: EntityIndex[],
): Attribute[] {
  const keys = prefix === '' ? (cfg.keys ?? []) : [];
  const out = [...cfg.properties.keys()]
    .filter((p) => !skip.has(p))
    .map((p) => column(p, cfg, env, prefix, keys));
  addIndexes(
    indexes,
    indexesOf(cfg, (p) => cfg.properties.get(p)?.columnName ?? `${prefix}${p}`),
  );
  for (const o of cfg.complex)
    out.push(...columnsOf(o.config, env, `${prefix}${o.nav}_`, new Set(), built, owner, indexes));
  for (const o of cfg.owned) {
    if (o.collection || (o.config.table && o.config.table !== (cfg.table ?? owner)))
      separateOwned(o, cfg, env, built, owner);
    else
      out.push(
        ...columnsOf(
          o.config,
          env,
          `${prefix}${o.nav}_`,
          new Set([...(o.config.ownerKey ?? []), ...(o.config.keys ?? [])]),
          built,
          owner,
          indexes,
        ),
      );
  }
  return out;
}

function separateOwned(
  o: OwnedConfig,
  owner: EntityConfig,
  env: Env,
  built: Built,
  ownerName: string,
): void {
  const name = o.config.table ?? `${ownerName}_${o.nav}`;
  const indexes: EntityIndex[] = [];
  const columns = columnsOf(o.config, env, '', new Set(), built, name, indexes).map((c) => ({
    ...c,
    pk: (o.config.keys ?? []).includes(c.name),
  }));
  built.tables.set(name, { name, columns, indexes });
  const fk = o.config.ownerKey ?? [];
  built.relations.push({
    source: name,
    target: owner.table ?? ownerName,
    sourceCardinality: o.collection ? 'zero-or-more' : 'zero-or-one',
    targetCardinality: 'one',
    identifying: true,
    label: '',
    onDelete: 'Cascade',
    foreignKey: { side: 'source', columns: fk, references: owner.keys ?? [] },
  });
}

/** Rodens konfiguration for et hierarki (via `HasBaseType`). */
function rootOf(name: string, configs: ReadonlyMap<string, EntityConfig>): string {
  const base = configs.get(name)?.baseType;
  return base && configs.has(short(base)) && short(base) !== name
    ? rootOf(short(base), configs)
    : name;
}

/** Baseklassernes konfiguration (nærmeste først) for en type i et TPC-hierarki: de har selv kolonner i tabellen. */
function tpcAncestors(name: string, configs: ReadonlyMap<string, EntityConfig>): EntityConfig[] {
  const out: EntityConfig[] = [];
  for (let base = configs.get(name)?.baseType; base; base = configs.get(short(base))?.baseType) {
    const cfg = configs.get(short(base));
    if (cfg) out.push(cfg);
    if (out.length > 32) break;
  }
  return out.reverse();
}

interface Placement {
  readonly root: string;
  readonly rootCfg: EntityConfig | undefined;
  readonly table: string;
  /** Egen tabel i et hierarki (TPT og TPC). */
  readonly separate: boolean;
  /** Deler tabel med roden (TPH): kolonnerne er valgfrie. */
  readonly derived: boolean;
  readonly keys: string[];
}

function placementOf(
  name: string,
  cfg: EntityConfig,
  configs: Map<string, EntityConfig>,
): Placement {
  const root = rootOf(name, configs);
  const rootCfg = configs.get(root);
  const separate = root !== name && cfg.table !== undefined && cfg.table !== rootCfg?.table;
  const table = separate || root === name ? (cfg.table ?? name) : (rootCfg?.table ?? root);
  const keys = root !== name ? (rootCfg?.keys ?? []) : (cfg.keys ?? []);
  return { root, rootCfg, table, separate, derived: root !== name && !separate, keys };
}

/** Kolonnerne en entitet bidrager med: rodens nøgle (TPT), baseklassernes (TPC) og egne. */
function entityColumns(
  name: string,
  cfg: EntityConfig,
  place: Placement,
  ctx: { configs: Map<string, EntityConfig>; env: Env; built: Built; indexes: EntityIndex[] },
): Attribute[] {
  const { configs, env, built, indexes } = ctx;
  const read = (c: EntityConfig, into: EntityIndex[]) =>
    columnsOf({ ...c, keys: place.keys }, env, '', new Set(), built, place.table, into);
  const tpc = place.rootCfg?.mapping === 'tpc' && place.root !== name;
  const inherited = tpc ? tpcAncestors(name, configs).flatMap((c) => read(c, indexes)) : [];
  const keyColumns =
    place.separate && place.rootCfg ? read(place.rootCfg, []).filter((c) => c.pk) : [];
  return [...keyColumns, ...inherited, ...read(cfg, indexes)];
}

function tablesOf(configs: Map<string, EntityConfig>, env: Env, built: Built): Map<string, string> {
  const tableOf = new Map<string, string>();
  for (const [name, cfg] of configs) {
    if (cfg.noTable) continue;
    const place = placementOf(name, cfg, configs);
    tableOf.set(name, place.table);
    const target = built.tables.get(place.table) ?? { name: place.table, columns: [], indexes: [] };
    built.tables.set(place.table, target);
    const columns = entityColumns(name, cfg, place, {
      configs,
      env,
      built,
      indexes: target.indexes,
    });
    for (const c of columns)
      if (!target.columns.some((x) => x.name === c.name))
        target.columns.push(place.derived && !c.pk ? { ...c, nullable: true } : c);
    if (place.root === name && cfg.discriminator && hasDerived(name, configs))
      addDiscriminator(target, cfg.discriminator.column ?? 'Discriminator');
  }
  return tableOf;
}

const hasDerived = (name: string, configs: ReadonlyMap<string, EntityConfig>) =>
  [...configs.values()].some((o) => o.baseType && short(o.baseType) === name);

function addDiscriminator(table: Table, column: string): void {
  if (!table.columns.some((c) => c.name === column))
    table.columns.push({ ...emptyAttribute(column, 'text'), nullable: false });
}

function relationsOf(
  configs: Map<string, EntityConfig>,
  tableOf: ReadonlyMap<string, string>,
  built: Built,
): void {
  for (const [name, cfg] of configs)
    for (const r of cfg.relations) {
      const principal = r.navType ? short(r.navType) : '';
      const source = tableOf.get(name);
      const target = tableOf.get(principal);
      const pcfg = configs.get(rootOf(principal, configs));
      if (!source || !target || r.foreignKey.length === 0) continue;
      const colOf = (p: string) => cfg.properties.get(p)?.columnName ?? p;
      const cols = r.foreignKey.map(colOf);
      const attrs = built.tables.get(source)?.columns ?? [];
      const required =
        r.required ?? cols.every((c) => attrs.find((a) => a.name === c)?.nullable === false);
      built.relations.push({
        source,
        target,
        sourceCardinality: r.end === 'WithOne' ? 'zero-or-one' : 'zero-or-more',
        targetCardinality: required ? 'one' : 'zero-or-one',
        identifying: cols.every((c) => attrs.find((a) => a.name === c)?.pk),
        label: '',
        ...(r.onDelete ? { onDelete: r.onDelete } : {}),
        foreignKey: {
          side: 'source',
          columns: cols,
          references: (r.principalKey.length ? r.principalKey : (pcfg?.keys ?? [])).map(
            (k) => pcfg?.properties.get(k)?.columnName ?? k,
          ),
        },
      });
    }
}

/** Bygger ER-modellen af en ModelSnapshot, eller null hvis ingen af filerne har en. */
export function buildSnapshotModel(
  types: readonly CodeType[],
  env: Env,
  title: string,
): EfResult | null {
  const snapshots = types.filter((t) => t.snapshot.length > 0);
  if (snapshots.length === 0) return null;
  const warnings: string[] = [];
  const configs = new Map<string, EntityConfig>();
  for (const chain of snapshots.flatMap((t) => t.snapshot)) {
    if (!chain.entity) continue;
    const name = short(chain.entity);
    const cfg = configs.get(name) ?? emptyConfig();
    configs.set(name, cfg);
    applyChain(cfg, chain.calls, (w) => warnings.push(w), name);
  }
  const built: Built = { tables: new Map(), relations: [] };
  const tableOf = tablesOf(configs, env, built);
  relationsOf(configs, tableOf, built);
  const model: ErModel = {
    title,
    entities: [...built.tables.values()].map((t) => ({
      name: t.name,
      attributes: t.columns,
      ...(t.indexes.length > 0 ? { indexes: t.indexes } : {}),
    })),
    relations: built.relations,
  };
  return { model: finishIndexes(model), warnings: [...new Set(warnings)] };
}
