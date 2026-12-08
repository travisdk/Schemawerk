// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { emptyAttribute, type Attribute } from '@schemawerk/diagram-er';
import type { EntityConfig, OwnedConfig, PropertyConfig } from './efcore-config';
import { slotsOf, type Env, type Slot } from './efcore-env';
import { targetOf, type EmbeddedKinds } from './efcore-entities';
import { attr, columnType, isValueType } from './efcore-types';
import type { CodeMember, CodeType } from './model';
import { parseTypeExpr } from './type-text';

const num = (v: string | undefined) => (v !== undefined && /^\d+$/.test(v) ? Number(v) : null);

const ENUM_TYPES: Record<string, string> = { byte: 'tinyint', short: 'smallint', long: 'bigint' };

/** Kolonnetypen for en C#-type efter værdikonvertering, enum og eksplicit type. */
export function typeOfProperty(
  type: string,
  cfg: PropertyConfig,
  member: CodeMember | null,
  env: Env,
  depth = 0,
): string {
  const column = member ? attr(member, 'Column') : undefined;
  const explicit = cfg.columnType ?? column?.args.find((a) => a.startsWith('TypeName='))?.slice(9);
  if (explicit) return explicit;
  const maxLength =
    cfg.maxLength ??
    num(member ? attr(member, 'MaxLength')?.args[0] : undefined) ??
    num(member ? attr(member, 'StringLength')?.args[0] : undefined);
  const expr = parseTypeExpr(type);
  const conv = cfg.conversion;
  let result: string;
  if (conv?.provider) result = columnType(conv.provider, maxLength, env.enums);
  else if (conv?.member && depth < 3)
    result = viaMember(expr.name, conv.member, maxLength, env, depth);
  else if (env.enums.has(expr.name)) result = ENUM_TYPES[env.enums.get(expr.name) ?? ''] ?? 'int';
  else result = columnType(type, maxLength, env.enums);
  const precision =
    cfg.precision ?? attr(member ?? { attributes: [] }, 'Precision')?.args.join(',');
  return precision && result === 'decimal' ? `decimal(${precision})` : result;
}

/** `HasConversion(id => id.Value, …)`: kolonnen får typen af medlemmet på værditypen. */
function viaMember(
  typeName: string,
  member: string,
  maxLength: number | null,
  env: Env,
  depth: number,
): string {
  const owner = env.byName.get(typeName);
  const slot = owner ? slotsOf(owner, env, new Set()).get(member) : undefined;
  return slot
    ? typeOfProperty(slot.type, maxLength ? { maxLength } : {}, slot.member, env, depth + 1)
    : columnType(typeName, maxLength, env.enums);
}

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
          (env.nullable(slot.owner) && isReferenceEntity(expr.name, env)))));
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
const isReferenceEntity = (name: string, env: Env) => env.byName.get(name)?.kind === 'class';
