// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ViewMember } from './view';
import { COLLECTION_NAMES, csharpType, VALUE_TYPES } from './gen-names';
import { parseTypeExpr } from './type-text';

/** C#-medlemmer: properties med nullable reference types, metoder med NotImplementedException. */

export const VISIBILITY_CS: Record<string, string> = {
  public: 'public',
  private: 'private',
  protected: 'protected',
  internal: 'internal',
  'protected internal': 'protected internal',
  'private protected': 'private protected',
};

/** Typen en egenskab får ud fra multiplicitet; `List<T>` for samlinger. */
export function propertyType(m: ViewMember): string {
  const base = csharpType(m.type || 'object');
  switch (m.multiplicity) {
    case '0..1':
      return base.endsWith('?') ? base : `${base}?`;
    case '0..*':
    case '1..*':
      return `List<${base.replace(/\?$/, '')}>`;
    default:
      return base;
  }
}

/** Standardværdi der gør en ikke-nullable egenskab gyldig (ellers `null!`, som EF-modeller bruger). */
export function initializerFor(type: string, valueTypes: ReadonlySet<string> = new Set()): string {
  const expr = parseTypeExpr(type);
  if (
    expr.nullable ||
    (expr.arrays === 0 && (VALUE_TYPES.has(expr.name) || valueTypes.has(expr.name)))
  )
    return '';
  if (COLLECTION_NAMES.has(expr.name)) return ' = new();';
  if (expr.name === 'string' && expr.arrays === 0) return ' = string.Empty;';
  return ' = null!;';
}

export function propertyLines(
  m: ViewMember,
  indent: string,
  inInterface: boolean,
  valueTypes: ReadonlySet<string> = new Set(),
): string[] {
  const type = propertyType(m);
  const out: string[] = [];
  if (m.tag) out.push(`${indent}// @uml ${m.tag}`);
  if (m.multiplicity === '1..*') out.push(`${indent}[MinLength(1)]`);
  const vis = inInterface ? '' : `${VISIBILITY_CS[m.visibility] ?? 'public'} `;
  const stat = m.isStatic ? 'static ' : '';
  const init = inInterface ? ' ' : initializerFor(type, valueTypes);
  out.push(
    `${indent}${vis}${stat}${type} ${m.name} { get; set; }${init}`.replace(
      / \{ get; set; } \s*$/,
      ' { get; set; }',
    ),
  );
  return out;
}

function paramList(m: ViewMember): string {
  return m.params
    .map((p) => {
      const type = csharpType(p.type || 'object');
      const value =
        p.defaultValue !== null ? ` = ${p.defaultValue}` : p.optional ? ' = default' : '';
      return `${type} ${p.name}${value}`;
    })
    .join(', ');
}

/** En operation: metode (med tom krop der kaster) eller konstruktør når den har klassens navn og ingen type. */
/** Hvordan en metode forholder sig til basisklassernes metoder: `override` for abstrakte, `new` for skjulte. */
export type OverrideKind = 'override' | 'new' | null;

export function operationLines(
  m: ViewMember,
  className: string,
  indent: string,
  kind: string,
  override: OverrideKind = null,
): string[] {
  const out: string[] = [];
  if (m.tag) out.push(`${indent}// @uml ${m.tag}`);
  const isCtor = m.name === className && m.type === '';
  const inInterface = kind === 'interface';
  const vis = inInterface ? '' : `${VISIBILITY_CS[m.visibility] ?? 'public'} `;
  const abstract = m.isAbstract && kind === 'abstract' ? 'abstract ' : '';
  const stat = m.isStatic ? 'static ' : '';
  const modifier = override && !abstract && !m.isStatic ? `${override} ` : '';
  const generic = m.name.includes('<') ? m.name.slice(m.name.indexOf('<')) : '';
  const bareName = m.name.includes('<') ? m.name.slice(0, m.name.indexOf('<')) : m.name;
  const head = isCtor
    ? `${vis}${className}(${paramList(m)})`
    : `${vis}${stat}${abstract}${modifier}${csharpType(m.type || 'void')} ${bareName}${generic}(${paramList(m)})`;
  const bodyless = inInterface || abstract !== '';
  out.push(bodyless ? `${indent}${head};` : `${indent}${head}`);
  if (!bodyless) {
    out.push(`${indent}{`);
    out.push(`${indent}    throw new NotImplementedException();`);
    out.push(`${indent}}`);
  }
  return out;
}
