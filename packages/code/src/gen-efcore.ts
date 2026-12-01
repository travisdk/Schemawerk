// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeGenerated, DiagramDocument, GeneratedFile } from '@schemawerk/core';
import {
  documentToModel,
  type Attribute,
  type ErModel,
  type ModelEntity,
  type ModelRelation,
} from '@schemawerk/diagram-er';
import { initializerFor } from './gen-csharp-members';
import { columnMapping, type ColumnMapping } from './gen-efcore-columns';
import { entityClassName, propName, VALUE_TYPES } from './gen-names';

/** ER-diagram → C# med EF Core: én fil pr. entitet, og én DbContext med DbSet og OnModelCreating. */

export interface EfCoreOptions {
  readonly namespace: string;
}

/** Klassenavnet for hver tabel (entiteterne i diagrammet, i rækkefølge). */
type ClassOf = ReadonlyMap<string, string>;

const USINGS = [
  'using System;',
  'using System.Collections.Generic;',
  'using System.ComponentModel.DataAnnotations;',
  'using System.ComponentModel.DataAnnotations.Schema;',
];

function classNames(model: ErModel): Map<string, string> {
  const used = new Set<string>();
  const out = new Map<string, string>();
  for (const e of model.entities) {
    const base = entityClassName(e.name) || 'Entity';
    let cls = base;
    for (let n = 2; used.has(cls); n++) cls = `${base}${n}`;
    used.add(cls);
    out.set(e.name, cls);
  }
  return out;
}

/** Relationen hvis fremmednøgle indeholder kolonnen (den afhængige entitets FK). */
function relationOfColumn(
  model: ErModel,
  table: string,
  column: string,
): ModelRelation | undefined {
  return model.relations.find((r) => r.source === table && r.foreignKey?.columns.includes(column));
}

/** Standardværdier der kan skrives i C# (tal og bool); alt andet bevares ikke. */
function numericDefault(a: Attribute): string | null {
  if (a.default === null) return null;
  return /^-?\d+(\.\d+)?$|^(true|false)$/i.test(a.default) ? a.default : null;
}

function propertyLines(
  a: Attribute,
  prop: string,
  map: ColumnMapping,
  fkNav: string | null,
): string[] {
  const lines: string[] = [];
  if (a.pk) lines.push('    [Key]');
  if (prop !== a.name || map.typeName !== null) {
    const args = [
      prop !== a.name ? `"${a.name}"` : '',
      map.typeName !== null ? `TypeName = "${map.typeName}"` : '',
    ]
      .filter(Boolean)
      .join(', ');
    lines.push(`    [Column(${args})]`);
  }
  if (map.maxLength !== null) lines.push(`    [MaxLength(${map.maxLength})]`);
  const nullable = !a.pk && a.nullable;
  if (!nullable && !a.pk && !VALUE_TYPES.has(map.cs) && map.cs !== 'string')
    lines.push('    [Required]');
  if (fkNav) lines.push(`    [ForeignKey(nameof(${fkNav}))]`);
  const type = nullable ? `${map.cs}?` : map.cs;
  lines.push(`    public ${type} ${prop} { get; set; }${nullable ? '' : initializerFor(type)}`);
  return lines;
}

/** Navigationerne en entitet får: den afhængige har forælderen, forælderen har samlingen (eller én ved 1:1). */
function navigationLines(
  model: ErModel,
  table: string,
  classOf: ClassOf,
  warnings: string[],
): string[] {
  const lines: string[] = [];
  for (const r of model.relations) {
    if (!r.foreignKey) continue;
    const dep = classOf.get(r.source);
    const principal = classOf.get(r.target);
    if (!dep || !principal) continue;
    if (r.source === table) {
      const columns =
        model.entities
          .find((e) => e.name === r.source)
          ?.attributes.filter((a) => r.foreignKey?.columns.includes(a.name)) ?? [];
      const optional = columns.some((a) => a.nullable);
      lines.push(
        `    public ${principal}${optional ? '?' : ''} ${principal} { get; set; }${optional ? '' : ' = null!;'}`,
        '',
      );
    }
    if (r.target === table) {
      if (r.sourceCardinality === 'zero-or-one') {
        lines.push(`    public ${dep}? ${dep} { get; set; }`, '');
      } else {
        if (r.sourceCardinality !== 'zero-or-more')
          warnings.push(
            `${r.source} → ${r.target}: kardinaliteten ${r.sourceCardinality} udtrykkes som en samling.`,
          );
        lines.push(
          `    public ICollection<${dep}> ${propName(r.source)} { get; set; } = new List<${dep}>();`,
          '',
        );
      }
    }
  }
  return lines;
}

function entityFile(
  entity: ModelEntity,
  cls: string,
  model: ErModel,
  classOf: ClassOf,
  options: EfCoreOptions,
  warnings: string[],
): GeneratedFile {
  const body: string[] = [];
  for (const a of entity.attributes) {
    if (a.type.trim() === '')
      warnings.push(`${entity.name}.${a.name}: ingen datatype; den bliver til string.`);
    if (a.comment !== null) warnings.push(`${entity.name}.${a.name}: kommentaren bevares ikke.`);
    if (a.default !== null && numericDefault(a) === null)
      warnings.push(
        `${entity.name}.${a.name}: standardværdien «${a.default}» kan ikke udtrykkes og bevares ikke.`,
      );
    const relation = relationOfColumn(model, entity.name, a.name);
    const fkNav = relation ? (classOf.get(relation.target) ?? null) : null;
    body.push(...propertyLines(a, propName(a.name), columnMapping(a.type), fkNav), '');
  }
  body.push(...navigationLines(model, entity.name, classOf, warnings));
  const trimmed = body.slice(0, body.length - (body.at(-1) === '' ? 1 : 0));
  const lines = [...USINGS, ''];
  if (options.namespace) lines.push(`namespace ${options.namespace};`, '');
  lines.push(`[Table("${entity.name}")]`, `public class ${cls}`, '{', ...trimmed, '}', '');
  return { path: `${cls}.cs`, text: lines.join('\n') };
}

function contextFile(
  model: ErModel,
  classOf: ClassOf,
  contextName: string,
  options: EfCoreOptions,
): GeneratedFile {
  const lines = [
    ...USINGS.filter((u) => !u.includes('DataAnnotations')),
    'using Microsoft.EntityFrameworkCore;',
    '',
  ];
  if (options.namespace) lines.push(`namespace ${options.namespace};`, '');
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
  const configure: string[] = [];
  for (const e of model.entities) {
    const cls = classOf.get(e.name);
    if (!cls) continue;
    for (const a of e.attributes) {
      const prop = propName(a.name);
      if (a.unique && !a.pk)
        configure.push(
          `        modelBuilder.Entity<${cls}>().HasIndex(e => e.${prop}).IsUnique();`,
        );
      const value = numericDefault(a);
      if (value !== null)
        configure.push(
          `        modelBuilder.Entity<${cls}>().Property(e => e.${prop}).HasDefaultValue(${value});`,
        );
    }
  }
  lines.push(
    '',
    '    protected override void OnModelCreating(ModelBuilder modelBuilder)',
    '    {',
    ...configure,
    '    }',
    '}',
    '',
  );
  return { path: `${contextName}.cs`, text: lines.join('\n') };
}

/** Genererer C#-filerne for ER-diagrammet, og advarsler for det der ikke kan udtrykkes. */
export function generateEfCore(doc: DiagramDocument, options: EfCoreOptions): CodeGenerated {
  const model = documentToModel(doc);
  const classOf: ClassOf = classNames(model);
  const warnings: string[] = [];
  for (const r of model.relations) {
    if (!r.foreignKey)
      warnings.push(
        `${r.source} → ${r.target}: relationen har ingen fremmednøgle og bliver ikke til kode.`,
      );
    if (r.label)
      warnings.push(`${r.source} → ${r.target}: relationens navn «${r.label}» bevares ikke.`);
  }
  const files = model.entities.map((e) =>
    entityFile(
      e,
      classOf.get(e.name) ?? entityClassName(e.name),
      model,
      classOf,
      options,
      warnings,
    ),
  );
  const contextName = `${propName(doc.metadata.title || 'Model')}DbContext`;
  files.push(contextFile(model, classOf, contextName, options));
  return { files, warnings };
}
