// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { g } from './gen-messages';
import type { CodeGenerated, GeneratedFile } from '@schemawerk/core';
import { kebab, typeName } from './gen-names';
import { methodLines, propertyLine } from './gen-typescript-members';
import { canonicalView } from './gen-types';
import type { ClassView, ViewClass, ViewMember } from './view';

/** Klassediagram → TypeScript: én fil pr. type, eller alt i én fil; enums som enum eller union-typer. */

export interface TypescriptOptions {
  /** `per-type`: én fil pr. type; `single`: alle typer i én fil. */
  readonly layout: 'per-type' | 'single';
  /** `enum`: TypeScript enum; `union`: en union af strenge. */
  readonly enums: 'enum' | 'union';
  /** Filnavnet når alt er i én fil (uden endelse). */
  readonly moduleName: string;
}

const tsName = (c: ViewClass) => typeName(c.name);

function header(c: ViewClass, name: string): string {
  const generics = c.typeParams.length > 0 ? `<${c.typeParams.join(', ')}>` : '';
  const abstract = c.kind === 'abstract' ? 'abstract ' : '';
  if (c.kind === 'interface') {
    const ext = c.extends.length > 0 ? ` extends ${c.extends.map(typeName).join(', ')}` : '';
    return `export interface ${name}${generics}${ext}`;
  }
  const ext = c.extends.length > 0 ? ` extends ${c.extends.map(typeName).join(', ')}` : '';
  const impl =
    c.implements.length > 0 ? ` implements ${c.implements.map(typeName).join(', ')}` : '';
  return `export ${abstract}class ${name}${generics}${ext}${impl}`;
}

function enumLines(c: ViewClass, options: TypescriptOptions): string[] {
  if (options.enums === 'union') {
    const values = c.enumValues.map((v) => JSON.stringify(v.name));
    return [`export type ${tsName(c)} = ${values.join(' | ') || 'never'};`];
  }
  const values = c.enumValues.map(
    (v) => `    ${v.name}${v.value !== null ? ` = ${v.value}` : ''},`,
  );
  return [`export enum ${tsName(c)} {`, ...values, '}'];
}

/** Konstruktøren; en afledt klasse kalder `super` med basisklassens konstruktørparametre. */
function constructorLine(c: ViewClass, m: ViewMember, byName: Map<string, ViewClass>): string {
  const params = m.params.map((p) => `${p.name}: ${p.type || 'any'}`).join(', ');
  const base = c.extends[0] ? byName.get(c.extends[0]) : undefined;
  const baseCtor = base?.members.find(
    (x) => x.isOperation && x.name === base.name && x.type === '',
  );
  const superArgs = (baseCtor?.params ?? []).map((p) => p.name).join(', ');
  const superCall = c.extends.length > 0 ? ` super(${superArgs}); ` : '';
  return `    constructor(${params}) {${superCall}}`;
}

function classLines(c: ViewClass, byName: Map<string, ViewClass>): string[] {
  const name = tsName(c);
  const inInterface = c.kind === 'interface';
  const lines = [`${header(c, name)} {`];
  for (const m of c.members) {
    if (m.tag) lines.push(`    // @uml ${m.tag}`);
    if (m.isOperation) {
      if (m.name === name && m.type === '') lines.push(constructorLine(c, m, byName));
      else lines.push(...methodLines(m, '    ', inInterface));
    } else lines.push(propertyLine(m, '    ', inInterface));
  }
  lines.push('}');
  return lines;
}

/** Typer fra andre filer, som en type refererer til, så filen kan importere dem. */
function importsFor(c: ViewClass, owner: Map<string, string>, file: string): string[] {
  const text = [
    ...c.members.map((m) => `${m.type} ${m.params.map((p) => p.type).join(' ')}`),
    ...c.extends,
    ...c.implements,
  ].join(' ');
  const names = new Set(text.match(/[A-Za-z_]\w*/g) ?? []);
  const imports: string[] = [];
  const byFile = new Map<string, string[]>();
  for (const n of names) {
    const target = owner.get(n);
    if (!target || target === file || n === tsName(c)) continue;
    byFile.set(target, [...(byFile.get(target) ?? []), n]);
  }
  for (const [target, list] of byFile) {
    imports.push(
      `import { ${[...new Set(list)].sort().join(', ')} } from './${target.replace(/\.ts$/, '')}';`,
    );
  }
  return imports.sort();
}

/** Genererer TypeScript-filerne og advarsler for det der ikke kan udtrykkes. */
export function generateTypescriptClasses(
  input: ClassView,
  options: TypescriptOptions,
): CodeGenerated {
  const { view, unknown } = canonicalView(input, 'typescript');
  const warnings = [
    ...view.warnings,
    ...unknown.map((u) => g('types.unknown', { name: u.member, type: u.type })),
  ];
  const single = options.layout === 'single';
  const fileOf = (c: ViewClass) => (single ? `${options.moduleName}.ts` : `${kebab(tsName(c))}.ts`);
  const owner = new Map(view.classes.map((c) => [tsName(c), fileOf(c)] as const));
  for (const c of view.classes) {
    if (c.namespace) warnings.push(g('ts.namespace', { name: c.name, namespace: c.namespace }));
    if (c.kind === 'record' || c.kind === 'struct')
      warnings.push(g('ts.kind', { name: c.name, kind: c.kind }));
    if (c.kind === 'enum' && options.enums === 'union')
      warnings.push(g('ts.unionLoss', { name: c.name }));
    for (const m of c.members) {
      if (m.visibility === 'internal')
        warnings.push(g('ts.internal', { name: `${c.name}.${m.name}` }));
    }
  }
  const byName = new Map(view.classes.map((c) => [tsName(c), c] as const));
  const pieces = (c: ViewClass) =>
    c.kind === 'enum' ? enumLines(c, options) : classLines(c, byName);
  if (single) {
    const lines: string[] = [];
    for (const c of view.classes) lines.push(...pieces(c), '');
    return {
      files: [{ path: `${options.moduleName}.ts`, text: `${lines.join('\n').trimEnd()}\n` }],
      warnings,
    };
  }
  const files: GeneratedFile[] = view.classes.map((c) => {
    const imports = importsFor(c, owner, fileOf(c));
    const body = pieces(c).join('\n');
    return {
      path: fileOf(c),
      text: `${[...imports, imports.length ? '' : null].filter((l) => l !== null).join('\n')}${body}\n`,
    };
  });
  return { files, warnings };
}
