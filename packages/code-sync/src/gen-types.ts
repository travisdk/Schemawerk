// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { renderType, typeName } from './gen-names';
import { parseTypeExpr } from './type-text';
import type { ClassView, ViewClass, ViewMember } from './view';

/**
 * Typenavne i en klasse skrives om til målsprogets navne, én gang for hele visningen. Navne slås op
 * uden hensyn til store og små bogstaver (`String`, `Int`, `Boolean`), og en klasse i diagrammet
 * eller en typeparameter bevares altid. Det der hverken er indbygget, en kendt samling eller i
 * diagrammet, kopieres uændret og meldes som advarsel.
 */

export type TypeTarget = 'csharp' | 'typescript';

export interface UnknownType {
  /** Medlemmet der bruger typen, fx `Person.homepage`. */
  readonly member: string;
  readonly type: string;
}

const CSHARP: Record<string, string> = {
  string: 'string',
  char: 'char',
  bool: 'bool',
  boolean: 'bool',
  object: 'object',
  any: 'object',
  unknown: 'object',
  void: 'void',
  datetime: 'DateTime',
  date: 'DateTime',
  dateonly: 'DateOnly',
  timeonly: 'TimeOnly',
  timespan: 'TimeSpan',
  guid: 'Guid',
  list: 'List',
  ilist: 'IList',
  icollection: 'ICollection',
  ienumerable: 'IEnumerable',
  ireadonlylist: 'IReadOnlyList',
  hashset: 'HashSet',
  set: 'HashSet',
  dictionary: 'Dictionary',
  map: 'Dictionary',
  int: 'int',
  integer: 'int',
  int32: 'int',
  number: 'int',
  short: 'short',
  int16: 'short',
  long: 'long',
  int64: 'long',
  byte: 'byte',
  double: 'double',
  float: 'float',
  single: 'float',
  decimal: 'decimal',
};

const TYPESCRIPT: Record<string, string> = {
  string: 'string',
  char: 'string',
  guid: 'string',
  timeonly: 'string',
  timespan: 'string',
  bool: 'boolean',
  boolean: 'boolean',
  any: 'any',
  object: 'unknown',
  unknown: 'unknown',
  void: 'void',
  date: 'Date',
  datetime: 'Date',
  dateonly: 'Date',
  list: 'Array',
  ilist: 'Array',
  icollection: 'Array',
  ienumerable: 'Array',
  ireadonlylist: 'Array',
  hashset: 'Set',
  set: 'Set',
  dictionary: 'Map',
  map: 'Map',
  int: 'number',
  integer: 'number',
  int32: 'number',
  int16: 'number',
  int64: 'number',
  short: 'number',
  long: 'number',
  byte: 'number',
  number: 'number',
  double: 'number',
  float: 'number',
  single: 'number',
  decimal: 'number',
};

const TABLES: Record<TypeTarget, Record<string, string>> = {
  csharp: CSHARP,
  typescript: TYPESCRIPT,
};

/** Skrivemåden i målsproget; et navn der er kendt i diagrammet bevares. */
function canonicalName(name: string, target: TypeTarget, known: ReadonlySet<string>): string {
  if (known.has(name)) return name;
  return TABLES[target][name.toLowerCase()] ?? name;
}

/** Navne der er indbyggede, kendte samlinger eller skrevet i målsprogets form. */
function isKnownBuiltin(name: string, target: TypeTarget): boolean {
  const table = TABLES[target];
  return name.toLowerCase() in table || Object.values(table).includes(name);
}

function namesIn(text: string): string[] {
  const out: string[] = [];
  const walk = (e: ReturnType<typeof parseTypeExpr>) => {
    if (e.name) out.push(e.name);
    e.args.forEach(walk);
  };
  walk(parseTypeExpr(text));
  return out;
}

/** Navnene i en type der hverken er kendt i diagrammet eller indbygget. */
export function unknownTypeNames(
  text: string,
  target: TypeTarget,
  known: ReadonlySet<string>,
): string[] {
  return namesIn(text).filter((n) => !known.has(n) && !isKnownBuiltin(n, target));
}

/** Typen skrevet i målsproget; `T?` i C# og `T | null` i TypeScript. */
export function canonicalType(
  text: string,
  target: TypeTarget,
  known: ReadonlySet<string>,
): string {
  if (!text) return text;
  return renderType(
    text,
    (n) => canonicalName(n, target, known),
    target === 'csharp' ? '?' : ' | null',
  );
}

/** Visningen med alle typer skrevet i målsproget, og de typer der ikke kendes. */
export function canonicalView(
  view: ClassView,
  target: TypeTarget,
): { view: ClassView; unknown: UnknownType[] } {
  const classNames = view.classes.flatMap((c) => [
    c.name.split('<')[0] ?? c.name,
    typeName(c.name),
  ]);
  const unknown: UnknownType[] = [];
  const classes = view.classes.map((c: ViewClass) => {
    const known = new Set([...classNames, ...c.typeParams]);
    const convert = (m: ViewMember, text: string): string => {
      if (!text) return text;
      for (const type of unknownTypeNames(text, target, known))
        unknown.push({ member: `${c.name}.${m.name}`, type });
      return canonicalType(text, target, known);
    };
    const members = c.members.map((m) => ({
      ...m,
      type: convert(m, m.type),
      params: m.params.map((p) => ({ ...p, type: convert(m, p.type) })),
    }));
    return { ...c, members };
  });
  return { view: { ...view, classes }, unknown };
}
