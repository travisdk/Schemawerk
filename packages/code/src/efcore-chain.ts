// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  emptyConfig,
  type EntityConfig,
  type OwnedConfig,
  type PropertyConfig,
  type RelationConfig,
} from './efcore-config';
import type { FluentArg, FluentCall } from './model';

/** Tilstanden mens en kæde læses: hvad de næste kald (`HasMaxLength`, `IsRequired` …) gælder. */
interface Ctx {
  config: EntityConfig;
  readonly entity: string;
  readonly warn: (s: string) => void;
  property: PropertyConfig | null;
  relation: RelationConfig | null;
  navigation: string | null;
  index: string[] | null;
  owner: boolean;
}

type Handler = (ctx: Ctx, call: FluentCall) => void;

const names = (a: FluentArg | undefined): string[] => (a?.kind === 'members' ? [...a.names] : []);
export const argText = (a: FluentArg | undefined): string =>
  a?.kind === 'string'
    ? a.value
    : a?.kind === 'other'
      ? a.text
      : a
        ? String((a as { value: unknown }).value)
        : '';
const flag = (a: FluentArg | undefined) => (a?.kind === 'bool' ? a.value : true);
/** Navnet i `X.Y.Name` eller `"Name"`. */
const last = (s: string) => s.split('.').pop() ?? s;
const memberOrString = (a: FluentArg | undefined) => names(a)[0] ?? argText(a);

function property(config: EntityConfig, name: string): PropertyConfig {
  const found = config.properties.get(name) ?? {};
  config.properties.set(name, found);
  return found;
}

const keyNames = (args: readonly FluentArg[]) =>
  args[0]?.kind === 'members'
    ? [...args[0].names]
    : args.filter((a) => a.kind === 'string').map(argText);

function useProperty(ctx: Ctx, call: FluentCall) {
  const name = memberOrString(call.args[0]);
  ctx.property = property(ctx.config, name);
  if (call.typeArgs[0]) ctx.property.shadowType = call.typeArgs[0];
  ctx.relation = null;
  ctx.index = null;
  ctx.navigation = null;
}

function startRelation(ctx: Ctx, call: FluentCall) {
  const start = call.name as 'HasOne' | 'HasMany';
  const [first, second] = call.args;
  // ModelSnapshot: `HasOne("Namespace.Principal", "Navigation")` (andet argument kan være `null`).
  const snapshot = first?.kind === 'string' && call.args.length === 2;
  const nav = snapshot ? (second?.kind === 'string' ? second.value : '') : memberOrString(first);
  const navType = snapshot ? last(first.value) : (call.typeArgs[0] ?? null);
  ctx.relation = {
    start,
    nav,
    navType,
    end: null,
    inverse: '',
    foreignKey: [],
    principalKey: [],
    dependent: null,
    required: null,
    onDelete: null,
    join: null,
  };
  ctx.config.relations.push(ctx.relation);
  ctx.property = null;
  ctx.index = null;
}

function usingEntity(ctx: Ctx, call: FluentCall) {
  if (!ctx.relation) return;
  const config = emptyConfig();
  const inner = call.typeArgs[0] ?? null;
  const shared = inner?.startsWith('Dictionary<') ?? false;
  const nameArg = call.args[0]?.kind === 'string' ? call.args[0].value : null;
  for (const arg of call.args)
    if (arg.kind === 'members')
      for (const chain of arg.body) applyChain(config, chain.calls, ctx.warn, ctx.entity);
  ctx.relation.join = { type: shared ? null : inner, name: nameArg, config };
}

/** `OwnsOne`/`OwnsMany`/`ComplexProperty`: den indlejrede konfiguration, og hvem næste kald gælder. */
function nested(list: 'owned' | 'complex', collection: boolean): Handler {
  return (ctx, call) => {
    const strings = call.args.filter((a) => a.kind === 'string').map(argText);
    // ModelSnapshot: `OwnsOne("Type", "Nav", …)` og `ComplexProperty(typeof(…), "Nav", "Type", …)`.
    const snapshot = call.args[0]?.kind !== 'members';
    const nav = snapshot
      ? list === 'owned'
        ? (strings[1] ?? '')
        : (strings[0] ?? '')
      : memberOrString(call.args[0]);
    const type = snapshot
      ? last(strings[list === 'owned' ? 0 : 1] ?? '') || null
      : (call.typeArgs[0] ?? null);
    const lambda = call.args.slice(1).find((a) => a.kind === 'members');
    const owned: OwnedConfig = { nav, type, collection, config: emptyConfig() };
    ctx.config[list].push(owned);
    for (const chain of lambda?.kind === 'members' ? lambda.body : [])
      applyChain(owned.config, chain.calls, ctx.warn, owned.type ?? nav);
    if (!lambda) ctx.config = owned.config;
    ctx.property = null;
    ctx.relation = null;
  };
}

function discriminator(ctx: Ctx, call: FluentCall) {
  const column = call.args.length > 0 ? memberOrString(call.args[0]) : undefined;
  ctx.config.discriminator = {
    ...(column ? { column } : {}),
    ...(call.typeArgs[0] ? { type: call.typeArgs[0] } : {}),
  };
}

function required(ctx: Ctx, call: FluentCall) {
  const value = flag(call.args[0]);
  if (ctx.relation) ctx.relation.required = value;
  else if (ctx.navigation) {
    if (value) ctx.config.requiredNavs.add(ctx.navigation);
  } else if (ctx.property) ctx.property.required = value;
}

function foreignKey(ctx: Ctx, call: FluentCall) {
  const columns = keyNames(call.args);
  if (ctx.owner) ctx.config.ownerKey = columns;
  else if (ctx.relation) {
    ctx.relation.foreignKey = columns;
    ctx.relation.dependent = call.typeArgs[0] ? last(call.typeArgs[0]) : null;
  }
}

function conversion(ctx: Ctx, call: FluentCall) {
  if (!ctx.property) return;
  const member = names(call.args[0])[0];
  const provider = call.typeArgs[0];
  if (provider && !/Converter/.test(provider)) ctx.property.conversion = { provider };
  else if (member) ctx.property.conversion = { member };
  else
    ctx.warn(
      `HasConversion(…) for ${ctx.entity} uses a converter class; the column type is taken from the property type.`,
    );
}

function toTable(ctx: Ctx, call: FluentCall) {
  const [first, second] = call.args;
  if (first?.kind === 'string') ctx.config.table = first.value;
  if (second?.kind === 'string') ctx.config.schema = second.value;
  if (call.name === 'ToView') ctx.config.view = true;
}

function index(ctx: Ctx, call: FluentCall) {
  ctx.index = keyNames(call.args);
  ctx.property = null;
  ctx.relation = null;
}

const unique: Handler = (ctx, call) => {
  const [column] = ctx.index ?? [];
  if (ctx.index?.length === 1 && column && flag(call.args[0]))
    property(ctx.config, column).unique = true;
};

const onProperty =
  (apply: (p: PropertyConfig, call: FluentCall) => void): Handler =>
  (ctx, call) => {
    if (ctx.property) apply(ctx.property, call);
  };

const alternateKey: Handler = (ctx, call) => {
  const columns = keyNames(call.args);
  const [column] = columns;
  if (columns.length === 1 && column) property(ctx.config, column).unique = true;
};

const HANDLERS: Record<string, Handler> = {
  HasKey: (ctx, call) => void (ctx.config.keys = keyNames(call.args)),
  HasNoKey: (ctx) => void (ctx.config.noKey = true),
  ToTable: toTable,
  ToView: toTable,
  Property: useProperty,
  Ignore: (ctx, call) => void ctx.config.ignored.add(memberOrString(call.args[0])),
  HasIndex: index,
  IsUnique: unique,
  HasAlternateKey: alternateKey,
  HasMaxLength: onProperty(
    (p, c) => void (c.args[0]?.kind === 'number' && (p.maxLength = c.args[0].value)),
  ),
  HasColumnName: onProperty((p, c) => void (p.columnName = argText(c.args[0]))),
  HasColumnType: onProperty((p, c) => void (p.columnType = argText(c.args[0]))),
  HasDefaultValue: onProperty((p, c) => void (p.defaultValue = argText(c.args[0]))),
  HasDefaultValueSql: onProperty((p, c) => void (p.defaultValue = argText(c.args[0]))),
  HasPrecision: onProperty((p, c) => void (p.precision = c.args.map(argText).join(','))),
  HasConversion: conversion,
  HasField: (ctx, call) => {
    const field = argText(call.args[0]);
    if (ctx.property) ctx.property.field = field;
    else if (ctx.navigation) ctx.config.fields.set(ctx.navigation, field);
  },
  Navigation: (ctx, call) => {
    ctx.navigation = memberOrString(call.args[0]);
    ctx.property = null;
    ctx.relation = null;
  },
  IsRequired: required,
  HasOne: startRelation,
  HasMany: startRelation,
  WithOne: (ctx, call) => relationEnd(ctx, call),
  WithMany: (ctx, call) => relationEnd(ctx, call),
  HasForeignKey: foreignKey,
  HasPrincipalKey: (ctx, call) =>
    void (ctx.relation && (ctx.relation.principalKey = keyNames(call.args))),
  OnDelete: (ctx, call) =>
    void (ctx.relation && (ctx.relation.onDelete = last(argText(call.args[0])))),
  UsingEntity: usingEntity,
  HasBaseType: (ctx, call) =>
    void (ctx.config.baseType = call.typeArgs[0] ?? argText(call.args[0])),
  HasDiscriminator: discriminator,
  UseTphMappingStrategy: (ctx) => void (ctx.config.mapping = 'tph'),
  UseTptMappingStrategy: (ctx) => void (ctx.config.mapping = 'tpt'),
  UseTpcMappingStrategy: (ctx) => void (ctx.config.mapping = 'tpc'),
  OwnsOne: nested('owned', false),
  OwnsMany: nested('owned', true),
  ComplexProperty: nested('complex', false),
  WithOwner: (ctx) => void (ctx.owner = true),
};

function relationEnd(ctx: Ctx, call: FluentCall) {
  if (!ctx.relation) return;
  ctx.relation.end = call.name as 'WithOne' | 'WithMany';
  ctx.relation.inverse = memberOrString(call.args[0]);
}

/** Kald der hverken ændrer tabeller, kolonner, nøgler eller relationer, eller som ikke kan vises. */
const SILENT = new Set([
  'HasConstraintName',
  'HasDatabaseName',
  'HasName',
  'HasFilter',
  'HasComment',
  'HasAnnotation',
  'ValueGeneratedOnAdd',
  'ValueGeneratedNever',
  'ValueGeneratedOnAddOrUpdate',
  'ValueGeneratedOnUpdate',
  'UseIdentityColumn',
  'UseHiLo',
  'UseSequence',
  'HasValueGenerator',
  'UseIdentityAlwaysColumn',
  'UseSerialColumn',
  'IsConcurrencyToken',
  'IsRowVersion',
  'IsUnicode',
  'IsFixedLength',
  'HasValue',
  'IsComplete',
  'HasQueryFilter',
  'HasData',
  'ToSqlQuery',
  'ToFunction',
  'ToProcedure',
  'UsePropertyAccessMode',
  'AutoInclude',
  'HasCheckConstraint',
  'HasTrigger',
  'IsMemoryOptimized',
  'IsTemporal',
  'UseXminAsConcurrencyToken',
  'HasSentinel',
  'HasValueGeneratorFactory',
  'HasConversionPrecision',
  'IsDescending',
  'IncludeProperties',
  'UseCollation',
  'HasMethod',
  'HasOperators',
  'HasStorageParameter',
  'IsClustered',
  'IsCreatedConcurrently',
  'HasFillFactor',
  'UseAutoIncrement',
  'HasCharSet',
  'HasComputedColumnSql',
  'UseMySqlIdentityColumn',
  'IsSparse',
  'ValueGeneratedOnAddOrUpdateAndSet',
  'HasEnumTypeName',
  'HasAnnotations',
  'EnableSensitiveDataLogging',
  'HasTableOptions',
  'ExcludeFromMigrations',
  'IsRequiredNavigation',
  'HasChangeTrackingStrategy',
  'HasAfterSaveBehavior',
  'HasBeforeSaveBehavior',
  'HasSqlDefaultValue',
  'IsValueGenerated',
]);

/** Leverandørspecifikke kald om nøglegenerering (`UseIdentityByDefaultColumn`, `UseHiLo` …). */
const PROVIDER_SILENT = /^Use(Identity|Serial|HiLo|Sequence|Sqlite|Npgsql|SqlServer)/;

/** Læser en kæde efter `Entity<T>`; ukendte kald der kan påvirke strukturen giver en advarsel. */
export function applyChain(
  config: EntityConfig,
  calls: readonly FluentCall[],
  warn: (s: string) => void,
  entity: string,
): void {
  const ctx: Ctx = {
    config,
    entity,
    warn,
    property: null,
    relation: null,
    navigation: null,
    index: null,
    owner: false,
  };
  for (const call of calls) {
    const handler = HANDLERS[call.name];
    if (handler) handler(ctx, call);
    else if (!SILENT.has(call.name) && !PROVIDER_SILENT.test(call.name))
      warn(`Skipped unsupported configuration ${call.name}(…) for ${entity}.`);
  }
}
