// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { parseTypeExpr, type TypeExpr } from './type-text';

/** Navngivning og typeoversættelse for generatorerne. */

/** Et gyldigt identifikator: ukendte tegn fjernes, et tal først får et `_` foran. */
export function identifier(text: string): string {
  const cleaned = text.replace(/[^\p{L}\p{N}_]+(\p{L})?/gu, (_, next: string | undefined) =>
    (next ?? '').toUpperCase(),
  );
  const safe = cleaned.replace(/[^\p{L}\p{N}_]/gu, '');
  return /^\p{N}/u.test(safe) ? `_${safe}` : safe || '_';
}

export const pascal = (text: string) => {
  const id = identifier(text);
  return id.charAt(0).toUpperCase() + id.slice(1);
};

export const camel = (text: string) => {
  const id = identifier(text);
  return id.charAt(0).toLowerCase() + id.slice(1);
};

export const kebab = (text: string) =>
  identifier(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase();

/** Enkel ental for tabelnavne: `Orders` → `Order`, `categories` → `category`. */
export function singular(text: string): string {
  if (/ies$/i.test(text) && text.length > 3) return `${text.slice(0, -3)}y`;
  if (/ss$/i.test(text)) return text;
  if (/s$/i.test(text) && text.length > 1) return text.slice(0, -1);
  return text;
}

/** Enkelt flertal til samlinger: `Order` → `Orders`, `Category` → `Categories`; et navn der allerede ender på s røres ikke. */
export function plural(text: string): string {
  if (/[^aeiou]y$/i.test(text)) return `${text.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/i.test(text))
    return /s$/i.test(text) && !/ss$/i.test(text) ? text : `${text}es`;
  return `${text}s`;
}

/** Navnet på en type i C#: PascalCase, og generics (`Repo<T>`) tages ud. */
export const typeName = (text: string) => pascal(text.split('<')[0] ?? text);

/** Typeudtryk med navne oversat (fx TypeScript-typer til C#). */
export function renderType(text: string, map: (name: string) => string, nullable = '?'): string {
  const render = (e: TypeExpr): string => {
    const head = map(e.name);
    const args = e.args.length > 0 ? `<${e.args.map(render).join(', ')}>` : '';
    const arrays = '[]'.repeat(e.arrays);
    return `${head}${args}${arrays}${e.nullable ? nullable : ''}`;
  };
  return render(parseTypeExpr(text));
}

/** Værdityper i C#: de må ikke være null, med mindre typen er `?`. */
export const VALUE_TYPES = new Set([
  'int',
  'long',
  'short',
  'byte',
  'bool',
  'double',
  'float',
  'decimal',
  'char',
  'DateTime',
  'DateOnly',
  'TimeOnly',
  'TimeSpan',
  'Guid',
]);

/** Samlinger i C# (fx `List<T>`); de initialiseres så de ikke er null. */
export const COLLECTION_NAMES = new Set([
  'List',
  'IList',
  'ICollection',
  'IEnumerable',
  'IReadOnlyList',
  'HashSet',
  'Dictionary',
]);

/** Egenskabsnavn ud fra et kolonnenavn: `customer_id` → `CustomerId`. */
export function propName(text: string): string {
  const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const joined = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  return /^\p{N}/u.test(joined) ? `_${joined}` : joined || '_';
}

/** Klassenavn for en entitet: ental af tabelnavnet i PascalCase. */
export const entityClassName = (table: string) => propName(singular(table));
