// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { emptyAttribute, type Attribute, type ModelRelation } from '@schemawerk/diagram-er';
import type { PropertyConfig, RelationConfig } from './efcore-config';
import { typeOfProperty } from './efcore-column-types';
import { rootOf } from './efcore-entities';
import { isValueType } from './efcore-types';
import type { ManyToMany } from './efcore-links';
import { addColumns, type Layout, type Shared, type TableDef } from './efcore-tables';

/** Kolonnenavnet og typen for en entitets nøgle i dens tabel. */
export function keyColumns(
  e: ReturnType<typeof rootOf>,
  layout: Layout,
  keys: readonly string[],
): Attribute[] {
  const table = layout.tables.get(layout.tableOf.get(e) ?? '');
  return keys.map((k) => {
    const name =
      layout.columnOf.get(`${rootOf(e).name}.${k}`) ?? layout.columnOf.get(`${e.name}.${k}`) ?? k;
    return table?.columns.find((c) => c.name === name) ?? emptyAttribute(name, 'int');
  });
}

const fkFor = (rels: readonly RelationConfig[], target: string): string[] | undefined =>
  rels.find((r) => r.navType?.split('.').pop() === target && r.foreignKey.length > 0)?.foreignKey;

/** En ekstra kolonne i koblingstabellen (`Property<DateTime>("Enrolled")`); en værditype er påkrævet. */
function shadowColumn(prop: string, cfg: PropertyConfig, shared: Shared): Attribute {
  const type = cfg.shadowType ?? 'string';
  const required = cfg.required ?? isValueType(type, shared.env.values);
  return {
    ...emptyAttribute(cfg.columnName ?? prop, typeOfProperty(type, cfg, null, shared.env)),
    nullable: !required,
  };
}

/** En koblingstabel for en mange-til-mange-relation uden egen klasse: navne som EF Core giver dem. */
export function joinTable(
  m: ManyToMany,
  layout: Layout,
  shared: Shared,
): { table: TableDef; relations: ModelRelation[] } | null {
  if (m.join?.type && shared.entities.has(m.join.type)) return null;
  const [a, b] = [m.left, m.right].sort((x, y) => x.name.localeCompare(y.name));
  if (!a || !b || !layout.tableOf.get(a) || !layout.tableOf.get(b)) return null;
  const config = m.join?.config;
  const name = config?.table ?? m.join?.name ?? `${a.name}${b.name}`;
  const ends = [m.left, m.right].map((side, i) => {
    const other = i === 0 ? m.rightNav : m.leftNav;
    const keys = side.keys.length ? side.keys : ['Id'];
    const given = fkFor(config?.relations ?? [], side.name);
    return keyColumns(side, layout, keys).map((k, n) => ({
      principal: side,
      key: k,
      name: given?.[n] ?? `${other || side.name}${k.name === 'id' ? 'Id' : k.name}`,
    }));
  });
  const columns: Attribute[] = ends.flat().map((x) => ({
    ...emptyAttribute(x.name, x.key.type),
    pk: true,
    nullable: false,
  }));
  for (const [prop, cfg] of config?.properties ?? [])
    if (cfg.shadowType && !columns.some((c) => c.name === prop))
      columns.push(shadowColumn(prop, cfg, shared));
  const table: TableDef = { name, columns, indexes: [], owner: null };
  addColumns(layout, name, columns);
  const onDelete = (target: string) =>
    config?.relations.find((r) => r.navType?.split('.').pop() === target)?.onDelete ?? undefined;
  const relations = ends.map((end) => ({
    source: name,
    target: layout.tableOf.get(end[0]?.principal as never) ?? '',
    sourceCardinality: 'zero-or-more' as const,
    targetCardinality: 'one' as const,
    identifying: true,
    label: '',
    onDelete: onDelete(end[0]?.principal.name ?? ''),
    foreignKey: {
      side: 'source' as const,
      columns: end.map((x) => x.name),
      references: end.map((x) => x.key.name),
    },
  }));
  return { table, relations };
}
