// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeGenerated, GeneratedFile } from '@schemawerk/core';
import type { Attribute, EntityIndex, ErModel } from '@schemawerk/diagram-er';
import type { RelPlan } from './gen-efcore-relations';
import { propName } from './gen-names';
import { usingsFor } from './gen-usings';

/** DbContext-filen: DbSet pr. entitet og OnModelCreating med det der ikke kan stå som attributter. */

const numericDefault = (a: Attribute): string | null =>
  a.default !== null && /^-?\d+(\.\d+)?$|^(true|false)$/i.test(a.default) ? a.default : null;

/** `e => e.A` eller `e => new { e.A, e.B }`. */
const lambda = (props: readonly string[], v = 'e') =>
  props.length === 1
    ? `${v} => ${v}.${props[0]}`
    : `${v} => new { ${props.map((p) => `${v}.${p}`).join(', ')} }`;

const csString = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** `HasIndex(e => new { e.A, e.B }).IsUnique().HasFilter("…").HasDatabaseName("…")`. */
function indexLine(cls: string, i: EntityIndex): string {
  const unique = i.unique ? '.IsUnique()' : '';
  const filter = i.filter ? `.HasFilter(${csString(i.filter)})` : '';
  const name = i.name ? `.HasDatabaseName(${csString(i.name)})` : '';
  const columns = lambda(i.columns.map(propName));
  return `        modelBuilder.Entity<${cls}>().HasIndex(${columns})${unique}${filter}${name};`;
}

function relationLine(p: RelPlan): string {
  const dep = `        modelBuilder.Entity<${p.dep}>()`;
  const nav = `.HasOne(e => e.${p.depNav})`;
  const inverse = p.oneToOne ? `.WithOne(e => e.${p.prinNav})` : `.WithMany(e => e.${p.prinNav})`;
  const fk = p.oneToOne
    ? `.HasForeignKey<${p.dep}>(${lambda(p.fk)})`
    : `.HasForeignKey(${lambda(p.fk)})`;
  const lambdaKey = lambda(p.keys);
  const key = p.explicitKey
    ? `.HasPrincipalKey${p.oneToOne ? `<${p.principal}>` : ''}(${lambdaKey})`
    : '';
  const del = p.relation.onDelete ? `.OnDelete(DeleteBehavior.${p.relation.onDelete})` : '';
  const required = p.optional ? '' : '.IsRequired()';
  return `${dep}${nav}${inverse}${fk}${key}${del}${required};`;
}

function configure(
  model: ErModel,
  classOf: ReadonlyMap<string, string>,
  plans: readonly RelPlan[],
): string[] {
  const out: string[] = [];
  for (const e of model.entities) {
    const cls = classOf.get(e.name);
    if (!cls) continue;
    const pks = e.attributes.filter((a) => a.pk).map((a) => propName(a.name));
    if (pks.length > 1) out.push(`        modelBuilder.Entity<${cls}>().HasKey(${lambda(pks)});`);
    for (const i of e.indexes ?? []) out.push(indexLine(cls, i));
    for (const a of e.attributes) {
      const prop = propName(a.name);
      if (a.unique && !a.pk)
        out.push(`        modelBuilder.Entity<${cls}>().HasIndex(e => e.${prop}).IsUnique();`);
      const value = numericDefault(a);
      if (value !== null)
        out.push(
          `        modelBuilder.Entity<${cls}>().Property(e => e.${prop}).HasDefaultValue(${value});`,
        );
    }
  }
  for (const p of plans) if (p.fluent) out.push(relationLine(p));
  return out;
}

export function contextFile(
  model: ErModel,
  classOf: ReadonlyMap<string, string>,
  plans: readonly RelPlan[],
  contextName: string,
  namespace: string,
): GeneratedFile {
  const lines = ['#nullable enable', ''];
  if (namespace) lines.push(`namespace ${namespace};`, '');
  lines.push(
    `public class ${contextName} : DbContext`,
    '{',
    `    public ${contextName}(DbContextOptions<${contextName}> options) : base(options) { }`,
    '',
  );
  for (const e of model.entities) {
    const cls = classOf.get(e.name);
    if (cls) lines.push(`    public DbSet<${cls}> ${propName(e.name)} { get; set; } = null!;`);
  }
  lines.push(
    '',
    '    protected override void OnModelCreating(ModelBuilder modelBuilder)',
    '    {',
    ...configure(model, classOf, plans),
    '    }',
    '}',
    '',
  );
  const usings = usingsFor(lines.join('\n'), ['Microsoft.EntityFrameworkCore']);
  return { path: `${contextName}.cs`, text: [lines[0], ...usings, ...lines.slice(1)].join('\n') };
}

export type { CodeGenerated };
