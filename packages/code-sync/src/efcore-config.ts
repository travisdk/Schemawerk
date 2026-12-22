// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { applyChain } from './efcore-chain';
import type { CodeType } from './model';

/** Konfigurationen af én entitet fra `Entity<T>(…)`-kæder og `IEntityTypeConfiguration<T>`, samlet. */

export interface PropertyConfig {
  columnName?: string;
  columnType?: string;
  maxLength?: number;
  precision?: string;
  required?: boolean;
  defaultValue?: string;
  /** Medlemmet (lambda) eller typen (`HasConversion<string>()`) en værdikonvertering gemmer som. */
  conversion?: { readonly provider?: string; readonly member?: string };
  /** `HasField`: det felt egenskaben læses og skrives gennem. */
  field?: string;
  /** `Property<int>("X")`: en skyggeegenskab (eller et felt) med den angivne type. */
  shadowType?: string;
}

export interface RelationConfig {
  /** HasOne / HasMany og navigationen (eller typen) den peger på. */
  readonly start: 'HasOne' | 'HasMany';
  readonly nav: string;
  readonly navType: string | null;
  /** WithOne / WithMany og den omvendte navigation (tom = ingen). */
  end: 'WithOne' | 'WithMany' | null;
  inverse: string;
  foreignKey: string[];
  principalKey: string[];
  /** Typen der har fremmednøglen, når den er angivet (`HasForeignKey<D>`). */
  dependent: string | null;
  required: boolean | null;
  onDelete: string | null;
  join: JoinConfig | null;
}

/** `UsingEntity`: koblingstabellen i en mange-til-mange-relation. */
export interface JoinConfig {
  readonly type: string | null;
  readonly name: string | null;
  readonly config: EntityConfig;
}

export interface OwnedConfig {
  readonly nav: string;
  readonly type: string | null;
  readonly collection: boolean;
  readonly config: EntityConfig;
}

export interface DiscriminatorConfig {
  column?: string;
  type?: string;
}

/** `HasIndex(…)` og `[Index(…)]`: egenskaberne i rækkefølge, unikhed, filter (`HasFilter`) og navn. */
export interface IndexConfig {
  readonly props: string[];
  unique: boolean;
  filter: string | null;
  name: string | null;
}

export interface EntityConfig {
  table?: string;
  schema?: string;
  view?: boolean;
  /** `ToTable((string)null)`: ingen tabel (den abstrakte rod i TPC). */
  noTable?: boolean;
  keys?: string[];
  noKey?: boolean;
  baseType?: string;
  mapping?: 'tph' | 'tpt' | 'tpc';
  discriminator?: DiscriminatorConfig;
  /** Fremmednøglen til ejeren, når typen er owned og har sin egen tabel (`WithOwner().HasForeignKey`). */
  ownerKey?: string[];
  readonly properties: Map<string, PropertyConfig>;
  readonly relations: RelationConfig[];
  readonly indexes: IndexConfig[];
  readonly ignored: Set<string>;
  readonly owned: OwnedConfig[];
  readonly complex: OwnedConfig[];
  /** Navigation → felt (`Navigation(…).HasField(…)`). */
  readonly fields: Map<string, string>;
  /** Navigationer der er markeret påkrævede (`Navigation(…).IsRequired()`). */
  readonly requiredNavs: Set<string>;
}

export const emptyConfig = (): EntityConfig => ({
  properties: new Map(),
  relations: [],
  indexes: [],
  ignored: new Set(),
  owned: [],
  complex: [],
  fields: new Map(),
  requiredNavs: new Set(),
});

/** Navnene på hjælpemetoder med en `ModelBuilder`-parameter; kald til dem er konfiguration vi allerede læser. */
function helperNames(types: readonly CodeType[]): Set<string> {
  const names = new Set<string>();
  for (const t of types)
    for (const m of t.members)
      if (m.kind === 'method' && m.params.some((p) => p.type === 'ModelBuilder')) names.add(m.name);
  return names;
}

/** Samler konfigurationen pr. entitet fra alle DbContext- og konfigurationsklasser. */
export function collectConfig(
  types: readonly CodeType[],
  warn: (s: string) => void,
): Map<string, EntityConfig> {
  const configs = new Map<string, EntityConfig>();
  const helpers = helperNames(types);
  for (const type of types) {
    for (const chain of type.fluent) {
      if (!chain.entity) {
        applyModelChain(chain.calls, helpers, warn);
        continue;
      }
      const config = configs.get(chain.entity) ?? emptyConfig();
      configs.set(chain.entity, config);
      applyChain(config, chain.calls, warn, chain.entity);
    }
  }
  mergeJoinConfigs(configs);
  return configs;
}

/** `UsingEntity<Join>(…)`: konfigurationen af koblingsklassen gælder den som en almindelig entitet. */
function mergeJoinConfigs(configs: Map<string, EntityConfig>): void {
  for (const config of [...configs.values()])
    for (const r of config.relations) {
      const join = r.join;
      if (!join?.type) continue;
      const target = configs.get(join.type) ?? emptyConfig();
      configs.set(join.type, target);
      for (const [k, v] of join.config.properties)
        target.properties.set(k, { ...target.properties.get(k), ...v });
      target.relations.push(...join.config.relations);
      target.indexes.push(...join.config.indexes);
      target.table ??= join.config.table;
      target.keys ??= join.config.keys;
    }
}

const MODEL_SILENT = new Set([
  'ApplyConfiguration',
  'ApplyConfigurationsFromAssembly',
  'HasDefaultSchema',
  'HasSequence',
  'HasAnnotation',
  'HasPostgresExtension',
  'HasPostgresEnum',
  'HasDbFunction',
  'UseCollation',
  'HasCharSet',
  'UseIdentityColumns',
  'UseHiLo',
  'UseSerialColumns',
  'UseIdentityAlwaysColumns',
  'HasPostgresRange',
  'HasCollation',
  'HasDatabaseMaxSize',
  'Ignore',
  'Owned',
  'HasChangeTrackingStrategy',
  'UsePropertyAccessMode',
  'HasMaxIdentifierLength',
  'HasPerformanceLevel',
  'HasServiceTier',
  'HasEdition',
]);

function applyModelChain(
  calls: readonly { readonly name: string }[],
  helpers: ReadonlySet<string>,
  warn: (s: string) => void,
): void {
  const name = calls[0]?.name ?? '';
  if (
    MODEL_SILENT.has(name) ||
    helpers.has(name) ||
    /^Use(Identity|Serial|HiLo|Sequence)/.test(name)
  )
    return;
  warn(`Skipped model-level configuration ${calls.map((c) => c.name).join('.')}.`);
}
