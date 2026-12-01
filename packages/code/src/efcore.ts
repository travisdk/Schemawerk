// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  emptyAttribute,
  type Attribute,
  type ErModel,
  type ModelEntity,
  type ModelRelation,
} from '@schemawerk/diagram-er';
import { collectConfig, type EntityConfig } from './efcore-config';
import { links, type Entity, type Link } from './efcore-links';
import { attr, columnType, isDbContext, isValueType, targetName } from './efcore-types';
import { isPrivate, type CodeMember, type CodeType } from './model';
import { parseTypeExpr } from './type-text';

export interface EfResult {
  readonly model: ErModel;
  readonly warnings: string[];
}

const num = (v: string | undefined) => (v !== undefined && /^\d+$/.test(v) ? Number(v) : null);

export function hasDbContext(types: readonly CodeType[]): boolean {
  const byName = new Map(types.map((t) => [t.name, t]));
  return types.some((t) => t.kind === 'class' && isDbContext(t, byName));
}

/** Entiteter: DbSet-typerne, konfigurerede typer og alt der kan nås via navigationer. */
function findEntities(
  types: readonly CodeType[],
  byName: Map<string, CodeType>,
  configs: Map<string, EntityConfig>,
) {
  const sets = new Map<string, string>();
  for (const ctx of types.filter((t) => isDbContext(t, byName)))
    for (const m of ctx.members) {
      const expr = parseTypeExpr(m.type);
      const arg = expr.name === 'DbSet' ? expr.args[0] : undefined;
      if (arg) sets.set(arg.name, m.name);
    }
  const wanted = new Set([...sets.keys(), ...configs.keys()]);
  const queue = [...wanted];
  while (queue.length > 0) {
    const type = byName.get(queue.pop() ?? '');
    for (const m of type?.members ?? []) {
      const { name } = targetName(m);
      const target = byName.get(name);
      if (target && target.kind === 'class' && !wanted.has(name) && !isDbContext(target, byName)) {
        wanted.add(name);
        queue.push(name);
      }
    }
  }
  return { sets, names: [...wanted].filter((n) => byName.get(n)?.kind === 'class') };
}

function entityOf(
  type: CodeType,
  sets: Map<string, string>,
  configs: Map<string, EntityConfig>,
  names: ReadonlySet<string>,
): Entity {
  const config: EntityConfig = configs.get(type.name) ?? { properties: new Map(), relations: [] };
  const tableAttr = type.attributes.find((a) => a.name === 'Table' || a.name === 'TableAttribute')
    ?.args[0];
  const props: CodeMember[] = [];
  const navs: Entity['navs'] = new Map();
  for (const m of type.members) {
    if (m.kind !== 'property' || m.isStatic || isPrivate(m.visibility) || attr(m, 'NotMapped'))
      continue;
    const { name, collection } = targetName(m);
    if (names.has(name)) navs.set(m.name, { target: name, collection, member: m });
    else props.push(m);
  }
  return {
    type,
    table: config.table ?? tableAttr ?? sets.get(type.name) ?? type.name,
    config,
    props,
    navs,
    keys: [],
  };
}

function keysOf(e: Entity): string[] {
  const fromClass = e.type.attributes.find((a) => a.name === 'PrimaryKey')?.args;
  if (e.config.noKey) return [];
  if (e.config.keys) return e.config.keys;
  if (fromClass?.length) return [...fromClass];
  const marked = e.props.filter((p) => attr(p, 'Key')).map((p) => p.name);
  if (marked.length) return marked;
  const conventional = e.props.find(
    (p) => /^id$/i.test(p.name) || p.name.toLowerCase() === `${e.type.name}id`.toLowerCase(),
  );
  return conventional ? [conventional.name] : [];
}

function columnOf(e: Entity, p: CodeMember, enums: ReadonlySet<string>): Attribute {
  const cfg = e.config.properties.get(p.name) ?? {};
  const column = attr(p, 'Column');
  const maxLength =
    cfg.maxLength ?? num(attr(p, 'MaxLength')?.args[0]) ?? num(attr(p, 'StringLength')?.args[0]);
  const typeName = cfg.columnType ?? column?.args.find((a) => a.startsWith('TypeName='))?.slice(9);
  const pk = e.keys.includes(p.name);
  const expr = parseTypeExpr(p.type);
  const required =
    cfg.required ??
    (Boolean(attr(p, 'Required')) ||
      (!expr.nullable && (isValueType(p.type, enums) || expr.name === 'string')));
  return {
    ...emptyAttribute(
      cfg.columnName ?? column?.args.find((a) => !a.includes('=')) ?? p.name,
      typeName ?? columnType(p.type, maxLength, enums),
    ),
    pk,
    unique: cfg.unique === true,
    nullable: !pk && !required,
    default: cfg.defaultValue ?? null,
  };
}

const columnName = (e: Entity, prop: string, enums: ReadonlySet<string>) => {
  const member = e.props.find((p) => p.name === prop);
  return member ? columnOf(e, member, enums).name : prop;
};

/** En relation i ER-modellen; manglende fremmednøgle-kolonner (skygge-egenskaber) oprettes. */
function relationOf(
  l: Link,
  modelEntities: Map<Entity, Attribute[]>,
  enums: ReadonlySet<string>,
): ModelRelation {
  const list = modelEntities.get(l.dependent) ?? [];
  const principalKeys = (l.principal.keys.length ? l.principal.keys : ['Id']).map((k) =>
    columnName(l.principal, k, enums),
  );
  const cols = l.fk.map((f, i) => {
    if (l.dependent.props.some((p) => p.name === f)) return columnName(l.dependent, f, enums);
    const type = l.principal.props.find((p) => p.name === (l.principal.keys[i] ?? 'Id'));
    list.push({
      ...emptyAttribute(f, type ? columnOf(l.principal, type, enums).type : 'int'),
      nullable: l.required !== true,
    });
    modelEntities.set(l.dependent, list);
    return f;
  });
  const attrs = modelEntities.get(l.dependent) ?? [];
  const required =
    l.required ?? attrs.filter((a) => cols.includes(a.name)).every((a) => !a.nullable);
  return {
    source: l.dependent.table,
    target: l.principal.table,
    sourceCardinality: l.oneToOne ? 'zero-or-one' : 'zero-or-more',
    targetCardinality: required ? 'one' : 'zero-or-one',
    identifying: cols.every((c) => attrs.find((a) => a.name === c)?.pk),
    label: '',
    foreignKey: { side: 'source', columns: cols, references: principalKeys.slice(0, cols.length) },
  };
}

/** Bygger ER-modellen af en EF Core-model i de indlæste typer. Null hvis der ikke er en DbContext. */
export function buildEfModel(types: readonly CodeType[], title: string): EfResult | null {
  if (!hasDbContext(types)) return null;
  const warnings: string[] = [];
  const byName = new Map(types.map((t) => [t.name, t]));
  const configs = collectConfig(types, (w) => warnings.push(w));
  const { sets, names } = findEntities(types, byName, configs);
  const enums = new Set(types.filter((t) => t.kind === 'enum').map((t) => t.name));
  const nameSet = new Set(names);
  const entities = new Map<string, Entity>();
  for (const n of names) {
    const t = byName.get(n);
    if (t) entities.set(n, entityOf(t, sets, configs, nameSet));
  }
  for (const e of entities.values()) e.keys = keysOf(e);
  const found = links(entities, warnings);
  const modelEntities = new Map<Entity, Attribute[]>();
  for (const e of entities.values())
    modelEntities.set(
      e,
      e.props.map((p) => columnOf(e, p, enums)),
    );
  const relations = found.map((l) => relationOf(l, modelEntities, enums));
  const entitiesOut: ModelEntity[] = [...modelEntities.entries()].map(([e, attributes]) => ({
    name: e.table,
    attributes:
      e.type.members.length === 0 && e.props.length === 0 ? joinAttributes(e, found) : attributes,
  }));
  return { model: { title, entities: entitiesOut, relations }, warnings };
}

function joinAttributes(join: Entity, found: Link[]): Attribute[] {
  return found
    .filter((l) => l.dependent === join)
    .flatMap((l) => l.fk.map((f) => ({ ...emptyAttribute(f, 'int'), pk: true, nullable: false })));
}
