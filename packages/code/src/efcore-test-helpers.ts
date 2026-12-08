// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Attribute, ErModel, ModelEntity, ModelRelation } from '@schemawerk/diagram-er';
import { buildEfModel, createEnv, type EfResult } from './efcore';
import { buildSnapshotModel } from './efcore-snapshot';
import { csharpTypes } from './test-helpers';

/** Hjælpere til EF Core-testene: C#-tekst ind, ER-model ud, og opslag der kaster ved manglende ting. */

export async function ef(source: string): Promise<EfResult> {
  const result = buildEfModel(await csharpTypes(source), 'T');
  if (!result) throw new Error('no EF Core model');
  return result;
}

export async function snapshot(source: string): Promise<EfResult> {
  const types = await csharpTypes(source);
  const result = buildSnapshotModel(
    types,
    createEnv(types, () => {}),
    'T',
  );
  if (!result) throw new Error('no model snapshot');
  return result;
}

export function table(m: { model: ErModel }, name: string): ModelEntity {
  const e = m.model.entities.find((x) => x.name === name);
  if (!e)
    throw new Error(`missing table ${name}: ${m.model.entities.map((x) => x.name).join(', ')}`);
  return e;
}

export const names = (m: { model: ErModel }) => m.model.entities.map((e) => e.name).sort();

export const columns = (m: { model: ErModel }, name: string) =>
  table(m, name).attributes.map((a) => a.name);

export function column(m: { model: ErModel }, tableName: string, name: string): Attribute {
  const a = table(m, tableName).attributes.find((x) => x.name === name);
  if (!a) throw new Error(`missing ${tableName}.${name}: ${columns(m, tableName).join(', ')}`);
  return a;
}

export function relation(
  m: { model: ErModel },
  source: string,
  target: string,
  fk?: string,
): ModelRelation {
  const r = m.model.relations.find(
    (x) =>
      x.source === source && x.target === target && (!fk || x.foreignKey?.columns.includes(fk)),
  );
  if (!r) throw new Error(`missing relation ${source} -> ${target}`);
  return r;
}

/** `class Db : DbContext` med DbSet for hver af typerne og et OnModelCreating-indhold. */
export const context = (sets: Record<string, string>, onModelCreating = '') =>
  `public class Db : DbContext {
${Object.entries(sets)
  .map(([t, n]) => `  public DbSet<${t}> ${n} { get; set; }`)
  .join('\n')}
  protected override void OnModelCreating(ModelBuilder modelBuilder) { ${onModelCreating} }
}`;
