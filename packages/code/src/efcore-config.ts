// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeType, FluentArg, FluentCall } from './model';

/** Konfigurationen af én entitet fra `Entity<T>(…)`-kæder, samlet på egenskaber og relationer. */
export interface PropertyConfig {
  columnName?: string;
  columnType?: string;
  maxLength?: number;
  required?: boolean;
  defaultValue?: string;
  unique?: boolean;
}

export interface RelationConfig {
  /** HasOne / HasMany og navigationen den peger på. */
  readonly start: 'HasOne' | 'HasMany';
  readonly nav: string;
  /** WithOne / WithMany og den omvendte navigation (tom = ingen). */
  end: 'WithOne' | 'WithMany' | null;
  inverse: string;
  foreignKey: string[];
  /** Typen der har fremmednøglen, når den er angivet (`HasForeignKey<D>`). */
  dependent: string | null;
  required: boolean | null;
}

export interface EntityConfig {
  table?: string;
  keys?: string[];
  noKey?: boolean;
  properties: Map<string, PropertyConfig>;
  relations: RelationConfig[];
}

const SILENT = new Set([
  'OnDelete',
  'HasConstraintName',
  'ValueGeneratedOnAdd',
  'ValueGeneratedNever',
  'ValueGeneratedOnAddOrUpdate',
  'HasFilter',
  'HasDatabaseName',
  'HasName',
  'IsConcurrencyToken',
  'HasPrecision',
  'UseIdentityColumn',
  'IsUnicode',
  'IsRowVersion',
  'HasPrincipalKey',
  'HasComment',
  'HasAnnotation',
  'UseHiLo',
  'IsFixedLength',
]);

const members = (a: FluentArg | undefined) => (a?.kind === 'members' ? [...a.names] : []);
const text = (a: FluentArg | undefined) =>
  a?.kind === 'string'
    ? a.value
    : a?.kind === 'other'
      ? a.text
      : a
        ? String((a as { value: unknown }).value)
        : '';

const empty = (): EntityConfig => ({ properties: new Map(), relations: [] });

function property(config: EntityConfig, name: string): PropertyConfig {
  const found = config.properties.get(name) ?? {};
  config.properties.set(name, found);
  return found;
}

// Bevidst lang og forgrenet: én switch over EF Core-metodenavne. En opdeling ville sprede en
// sammenhængende tabel af kald over flere funktioner uden at gøre den lettere at læse.
/** Læser en kæde efter `Entity<T>`: nøgler, tabelnavn, egenskaber, indekser og relationer. */
function applyChain(
  config: EntityConfig,
  calls: readonly FluentCall[],
  warn: (s: string) => void,
  entity: string,
) {
  let current: PropertyConfig | null = null;
  let relation: RelationConfig | null = null;
  let indexColumns: string[] = [];
  let inIndex = false;
  for (const call of calls) {
    const [first] = call.args;
    switch (call.name) {
      case 'HasKey':
        config.keys =
          first?.kind === 'members'
            ? [...first.names]
            : first?.kind === 'string'
              ? [first.value]
              : [];
        break;
      case 'HasNoKey':
        config.noKey = true;
        break;
      case 'ToTable':
        config.table = text(first);
        break;
      case 'Property':
        current = property(config, members(first)[0] ?? text(first));
        inIndex = false;
        break;
      case 'HasIndex':
        indexColumns = members(first);
        inIndex = true;
        break;
      case 'IsUnique':
        if (inIndex && indexColumns.length === 1 && indexColumns[0])
          property(config, indexColumns[0]).unique = true;
        break;
      case 'HasMaxLength':
        if (current && first?.kind === 'number') current.maxLength = first.value;
        break;
      case 'HasColumnName':
        if (current) current.columnName = text(first);
        break;
      case 'HasColumnType':
        if (current) current.columnType = text(first);
        break;
      case 'HasDefaultValue':
        if (current) current.defaultValue = text(first);
        break;
      case 'IsRequired':
        if (relation) relation.required = first?.kind === 'bool' ? first.value : true;
        else if (current) current.required = first?.kind === 'bool' ? first.value : true;
        break;
      case 'HasOne':
      case 'HasMany':
        relation = {
          start: call.name,
          nav: members(first)[0] ?? '',
          end: null,
          inverse: '',
          foreignKey: [],
          dependent: null,
          required: null,
        };
        config.relations.push(relation);
        current = null;
        break;
      case 'WithOne':
      case 'WithMany':
        if (relation) {
          relation.end = call.name;
          relation.inverse = members(first)[0] ?? '';
        }
        break;
      case 'HasForeignKey':
        if (relation) {
          relation.foreignKey =
            first?.kind === 'members'
              ? [...first.names]
              : call.args.filter((a) => a.kind === 'string').map(text);
          relation.dependent = call.typeArgs[0] ?? null;
        }
        break;
      default:
        if (!SILENT.has(call.name))
          warn(`Skipped unsupported configuration ${call.name}(…) for ${entity}.`);
    }
  }
}

/** Samler konfigurationen pr. entitet fra alle DbContext- og konfigurationsklasser. */
export function collectConfig(
  types: readonly CodeType[],
  warn: (s: string) => void,
): Map<string, EntityConfig> {
  const configs = new Map<string, EntityConfig>();
  for (const type of types) {
    for (const chain of type.fluent) {
      if (!chain.entity) {
        warn(`Skipped model-level configuration ${chain.calls.map((c) => c.name).join('.')}.`);
        continue;
      }
      const config = configs.get(chain.entity) ?? empty();
      configs.set(chain.entity, config);
      applyChain(config, chain.calls, warn, chain.entity);
    }
  }
  return configs;
}
