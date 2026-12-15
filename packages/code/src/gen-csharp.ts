// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { usingsFor } from './gen-usings';
import { g } from './gen-messages';
import type { CodeGenerated, GeneratedFile } from '@schemawerk/core';
import { propName, typeName } from './gen-names';
import { canonicalView } from './gen-types';
import { operationLines, propertyLines, type OverrideKind } from './gen-csharp-members';
import type { ClassView, ViewClass, ViewMember } from './view';

/** Klassediagram → C#: én fil pr. type, med navnerum og `using` for typer i andre navnerum. */

export interface CsharpOptions {
  /** Egenskaber og metoder får PascalCase-navne (konstruktører og generiske metoder ændres ikke). */
  readonly pascalMembers?: boolean;
  /** Navnerum for typer der ikke har et (fra kodeimport). Tom: ingen navnerum. */
  readonly namespace: string;
}

const KEYWORD: Record<string, string> = {
  class: 'class',
  abstract: 'class',
  interface: 'interface',
  record: 'record',
  struct: 'struct',
  enum: 'enum',
};

const csName = (c: ViewClass) => typeName(c.name);

function header(c: ViewClass, name: string): string {
  const generics = c.typeParams.length > 0 ? `<${c.typeParams.join(', ')}>` : '';
  const abstract = c.kind === 'abstract' ? 'abstract ' : '';
  const bases = [...c.extends.map((b) => typeName(b)), ...c.implements.map((b) => typeName(b))];
  const list = bases.length > 0 ? ` : ${bases.join(', ')}` : '';
  return `public ${abstract}${KEYWORD[c.kind] ?? 'class'} ${name}${generics}${c.kind === 'enum' ? '' : list}`;
}

/** Metoden i en basisklasse med samme navn, og om den er abstrakt (så skal den overrides). */
function overrideFor(c: ViewClass, m: ViewMember, byName: Map<string, ViewClass>): OverrideKind {
  const seen = new Set<string>();
  const queue = [...c.extends];
  while (queue.length > 0) {
    const name = queue.shift() ?? '';
    if (seen.has(name)) continue;
    seen.add(name);
    const base = byName.get(name);
    if (!base) continue;
    const same = base.members.find(
      (x) => x.isOperation && x.name.split('<')[0] === m.name.split('<')[0] && !x.isStatic,
    );
    if (same) return same.isAbstract || base.kind === 'interface' ? 'override' : 'new';
    queue.push(...base.extends);
  }
  return null;
}

/** Medlemmer fra basisklasser (abstrakte) og interfaces, som en klasse skal implementere. */
function missingImplementations(
  c: ViewClass,
  byName: Map<string, ViewClass>,
  warnings: string[],
): void {
  if (c.kind === 'interface' || c.kind === 'enum') return;
  const own = new Set(c.members.map((m) => m.name.split('<')[0]));
  const seen = new Set<string>();
  const queue = [...c.extends, ...c.implements];
  while (queue.length > 0) {
    const base = byName.get(queue.shift() ?? '');
    if (!base || seen.has(base.name)) continue;
    seen.add(base.name);
    for (const m of base.members) {
      const required = m.isOperation && (m.isAbstract || base.kind === 'interface') && !m.isStatic;
      if (required && !own.has(m.name.split('<')[0] ?? ''))
        warnings.push(g('csharp.missing', { name: c.name, base: base.name, member: m.name }));
    }
    queue.push(...base.extends);
  }
}

function body(
  c: ViewClass,
  override: (m: ViewMember) => OverrideKind,
  valueTypes: ReadonlySet<string>,
): string[] {
  if (c.kind === 'enum') {
    const values = c.enumValues.map(
      (v) => `    ${v.name}${v.value !== null ? ` = ${v.value}` : ''},`,
    );
    return ['{', ...values, '}'];
  }
  const inInterface = c.kind === 'interface';
  const lines: string[] = ['{'];
  for (const m of c.members) {
    if (m.isOperation) lines.push(...operationLines(m, csName(c), '    ', c.kind, override(m)));
    else lines.push(...propertyLines(m, '    ', inInterface, valueTypes));
  }
  lines.push('}');
  return lines;
}

/** Typenavne en klasses medlemmer og arv refererer til. */
function referencedNames(c: ViewClass): Set<string> {
  const text = [
    ...c.members.map((m) => `${m.type} ${m.params.map((p) => p.type).join(' ')}`),
    ...c.extends,
    ...c.implements,
  ].join(' ');
  return new Set(text.match(/[A-Za-z_]\w*/g) ?? []);
}

function fileFor(
  c: ViewClass,
  namespaceOf: Map<string, string>,
  options: CsharpOptions,
  byName: Map<string, ViewClass>,
  valueTypes: ReadonlySet<string>,
): GeneratedFile {
  const ns = c.namespace || options.namespace;
  const usings = new Set<string>();
  if (c.members.some((m) => m.multiplicity === '1..*'))
    usings.add('System.ComponentModel.DataAnnotations');
  const refs = referencedNames(c);
  for (const other of refs) {
    const their = namespaceOf.get(other);
    if (their && their !== ns && their !== c.namespace) usings.add(their);
  }
  const members = [header(c, csName(c)), ...body(c, (m) => overrideFor(c, m, byName), valueTypes)];
  const lines = [...usingsFor(members.join('\n'), [...usings]), ''];
  if (ns) lines.push(`namespace ${ns};`, '');
  lines.push(...members);
  return { path: `${csName(c)}.cs`, text: `${lines.join('\n')}\n` };
}

/** Genererer C#-filerne og advarsler for det der ikke kan udtrykkes. */
/** Medlemmerne med PascalCase-navne; konstruktører (navnet som klassen) og generiske metoder står uændret. */
function pascalMembers(view: ClassView): ClassView {
  const classes = view.classes.map((c) => ({
    ...c,
    members: c.members.map((m) =>
      (m.name === c.name && m.type === '') || m.name.includes('<')
        ? m
        : { ...m, name: propName(m.name) },
    ),
  }));
  return { ...view, classes };
}

export function generateCsharpClasses(input: ClassView, options: CsharpOptions): CodeGenerated {
  const canonical = canonicalView(input, 'csharp');
  const unknown = canonical.unknown;
  const view = options.pascalMembers === false ? canonical.view : pascalMembers(canonical.view);
  const warnings = [
    ...view.warnings,
    ...unknown.map((u) => g('types.unknown', { name: u.member, type: u.type })),
  ];
  const namespaceOf = new Map(
    view.classes.map((c) => [csName(c), c.namespace || options.namespace] as const),
  );
  for (const c of view.classes) {
    if (csName(c) !== c.name.split('<')[0])
      warnings.push(g('csharp.renamed', { name: c.name, csharp: csName(c) }));
    for (const m of c.members) {
      if (!m.isOperation && m.visibility === 'internal' && c.kind === 'interface')
        warnings.push(g('csharp.public', { name: `${c.name}.${m.name}` }));
    }
  }
  const byName = new Map(view.classes.map((c) => [c.name.split('<')[0] ?? c.name, c] as const));
  for (const c of view.classes) missingImplementations(c, byName, warnings);
  const valueTypes = new Set(
    view.classes.filter((c) => c.kind === 'enum' || c.kind === 'struct').map((c) => csName(c)),
  );
  const files = view.classes.map((c) => fileFor(c, namespaceOf, options, byName, valueTypes));
  return { files: files.map((f) => ({ ...f, text: f.text.replace(/\n{3,}/g, '\n\n') })), warnings };
}
