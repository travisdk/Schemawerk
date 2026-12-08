// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeGenerated, DiagramDocument, GeneratedFile } from '@schemawerk/core';
import {
  documentToModel,
  type Attribute,
  type ErModel,
  type ModelEntity,
} from '@schemawerk/diagram-er';
import { contextFile } from './gen-efcore-context';
import { initializerFor } from './gen-csharp-members';
import { columnMapping, type ColumnMapping } from './gen-efcore-columns';
import { planRelations, type RelPlan } from './gen-efcore-relations';
import { entityClassName, propName, VALUE_TYPES } from './gen-names';

/** ER-diagram → C# med EF Core: én fil pr. entitet, og én DbContext med DbSet og OnModelCreating. */

export interface EfCoreOptions {
  readonly namespace: string;
}

type ClassOf = ReadonlyMap<string, string>;

const USINGS = [
  '#nullable enable',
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

/** Standardværdier der kan skrives i C# (tal og bool); alt andet bevares ikke. */
function numericDefault(a: Attribute): string | null {
  if (a.default === null) return null;
  return /^-?\d+(\.\d+)?$|^(true|false)$/i.test(a.default) ? a.default : null;
}

function propertyLines(
  a: Attribute,
  prop: string,
  map: ColumnMapping,
  single: boolean,
  fkNav: string | null,
): string[] {
  const lines: string[] = [];
  if (a.pk && single) lines.push('    [Key]');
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

/** Navigationerne en klasse får: forælderen på den afhængige side, samlingen (eller én ved 1:1) på forælderen. */
function navigationLines(cls: string, plans: readonly RelPlan[]): string[] {
  const lines: string[] = [];
  for (const p of plans) {
    if (p.dep === cls) {
      const attrs = p.inverse ? [`    [InverseProperty(nameof(${p.principal}.${p.prinNav}))]`] : [];
      lines.push(
        ...attrs,
        `    public ${p.principal}${p.optional ? '?' : ''} ${p.depNav} { get; set; }${p.optional ? '' : ' = null!;'}`,
        '',
      );
    }
    if (p.principal === cls) {
      const attrs = p.inverse ? [`    [InverseProperty(nameof(${p.dep}.${p.depNav}))]`] : [];
      lines.push(
        ...attrs,
        p.oneToOne
          ? `    public ${p.dep}? ${p.prinNav} { get; set; }`
          : `    public ICollection<${p.dep}> ${p.prinNav} { get; set; } = new List<${p.dep}>();`,
        '',
      );
    }
  }
  return lines;
}

function entityFile(
  entity: ModelEntity,
  cls: string,
  plans: readonly RelPlan[],
  options: EfCoreOptions,
  warnings: string[],
): GeneratedFile {
  const body: string[] = [];
  const single = entity.attributes.filter((a) => a.pk).length === 1;
  const mine = plans.filter((p) => p.dep === cls || p.principal === cls);
  for (const a of entity.attributes) {
    if (a.type.trim() === '')
      warnings.push(`${entity.name}.${a.name}: ingen datatype; den bliver til string.`);
    if (a.comment !== null) warnings.push(`${entity.name}.${a.name}: kommentaren bevares ikke.`);
    if (a.default !== null && numericDefault(a) === null)
      warnings.push(
        `${entity.name}.${a.name}: standardværdien «${a.default}» kan ikke udtrykkes og bevares ikke.`,
      );
    const plan = mine.find(
      (p) => p.dep === cls && !p.fluent && p.fk.length === 1 && p.fk[0] === propName(a.name),
    );
    body.push(
      ...propertyLines(a, propName(a.name), columnMapping(a.type), single, plan?.depNav ?? null),
      '',
    );
  }
  body.push(...navigationLines(cls, mine));
  const trimmed = body.slice(0, body.length - (body.at(-1) === '' ? 1 : 0));
  const lines = [...USINGS, ''];
  if (options.namespace) lines.push(`namespace ${options.namespace};`, '');
  const keyless = entity.attributes.some((a) => a.pk) ? [] : ['[Keyless]'];
  lines.push(
    ...keyless,
    `[Table("${entity.name}")]`,
    `public class ${cls}`,
    '{',
    ...trimmed,
    '}',
    '',
  );
  return { path: `${cls}.cs`, text: lines.join('\n') };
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
  const plans = planRelations(model, classOf);
  const files = model.entities.map((e) =>
    entityFile(e, classOf.get(e.name) ?? entityClassName(e.name), plans, options, warnings),
  );
  const contextName = `${propName(doc.metadata.title || 'Model')}DbContext`;
  files.push(contextFile(model, classOf, plans, contextName, options.namespace));
  return { files, warnings };
}
