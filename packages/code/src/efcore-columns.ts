// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { emptyAttribute, type Attribute } from '@schemawerk/diagram-er';
import type { EntityConfig, OwnedConfig } from './efcore-config';
import type { Env, Slot } from './efcore-env';
import { targetOf, type EmbeddedKinds } from './efcore-entities';
import { typeOfProperty } from './efcore-column-types';
import { attr, isValueType } from './efcore-types';
import type { CodeType } from './model';
import { elementOf, parseTypeExpr, type TypeExpr } from './type-text';

export interface Classified {
  readonly scalars: Slot[];
  readonly navs: Slot[];
  readonly owned: { slot: Slot; owned: OwnedConfig }[];
  readonly complex: { slot: Slot; owned: OwnedConfig }[];
}

const ownedFor = (list: readonly OwnedConfig[], slot: Slot) =>
  list.find((o) => o.nav === slot.name);

/** Deler medlemmerne i skalare egenskaber, navigationer, owned og komplekse typer. */
export function classify(
  slots: ReadonlyMap<string, Slot>,
  config: EntityConfig,
  entities: ReadonlySet<string>,
  embedded: EmbeddedKinds,
): Classified {
  const out: Classified = { scalars: [], navs: [], owned: [], complex: [] };
  const all = new Map(slots);
  for (const [name, p] of config.properties)
    if (!all.has(name) && p.shadowType) all.set(name, shadow(name, p.shadowType));
  for (const slot of all.values()) {
    const m = slot.member;
    const configured = config.properties.has(slot.name);
    if (config.ignored.has(slot.name) || attr(m, 'NotMapped')) continue;
    const target = targetOf(slot.type);
    const complex = ownedFor(config.complex, slot) ?? implicit(target.name, 'complex', embedded);
    const owned = ownedFor(config.owned, slot) ?? implicit(target.name, 'owned', embedded);
    const visible =
      configured || (m.kind === 'property' && m.visibility === 'public' && m.writable);
    if (complex && (visible || ownedFor(config.complex, slot)))
      out.complex.push({ slot, owned: complex });
    else if (owned && (visible || target.collection))
      out.owned.push({ slot, owned: { ...owned, collection: target.collection } });
    else if (entities.has(target.name) && !embedded.has(target.name)) {
      if (m.kind === 'property' ? m.visibility === 'public' || configured : true)
        out.navs.push(slot);
    } else if (visible) out.scalars.push(slot);
  }
  return out;
}

const shadow = (name: string, type: string): Slot => ({
  name,
  type,
  owner: { name: '' } as CodeType,
  member: {
    kind: 'property',
    name,
    type,
    visibility: 'public',
    isStatic: false,
    isAbstract: false,
    isReadonly: false,
    params: [],
    attributes: [],
    tags: [],
    initializer: null,
    writable: true,
  },
});

/** Typen er owned/kompleks et andet sted (konfiguration eller attribut), så alle brug af den er det. */
function implicit(
  typeName: string,
  kind: 'owned' | 'complex',
  embedded: EmbeddedKinds,
): OwnedConfig | null {
  if (embedded.get(typeName) !== kind) return null;
  return { nav: '', type: typeName, collection: false, config: emptyConfigLike() };
}
const emptyConfigLike = (): EntityConfig => ({
  properties: new Map(),
  relations: [],
  indexes: [],
  ignored: new Set(),
  owned: [],
  complex: [],
  fields: new Map(),
  requiredNavs: new Set(),
});

/** En kolonne for en skalar egenskab; `prefix` bruges til owned og komplekse typer. */
export function columnFor(
  slot: Slot,
  config: EntityConfig,
  env: Env,
  prefix: string,
  keys: readonly string[],
): Attribute {
  const cfg = config.properties.get(slot.name) ?? {};
  const m = slot.member;
  const column = attr(m, 'Column');
  const expr = parseTypeExpr(slot.type);
  const pk = keys.includes(slot.name);
  const required =
    cfg.required ??
    (Boolean(attr(m, 'Required')) ||
      (!expr.nullable &&
        (isValueType(slot.type, env.values) ||
          (expr.name === 'string' && env.nullable(slot.owner)) ||
          (env.nullable(slot.owner) && isRequiredReference(expr, env)))));
  const name =
    cfg.columnName ?? column?.args.find((a) => !a.includes('=')) ?? `${prefix}${slot.name}`;
  return {
    ...emptyAttribute(name, typeOfProperty(slot.type, cfg, m, env)),
    pk,
    nullable: !pk && !required,
    default: cfg.defaultValue ?? null,
  };
}

/** En klasse (ikke enum eller struct) er en referencetype og dermed påkrævet i nullable-kontekst. */
const isRequiredReference = (expr: TypeExpr, env: Env) => {
  const kind = env.byName.get(expr.name)?.kind;
  if (kind === 'class' || (kind === 'record' && env.ids.has(expr.name))) return true;
  // En samling af id'er ligger i én kolonne, som EF Core gør påkrævet.
  return env.ids.has(elementOf(expr)?.name ?? '');
};
