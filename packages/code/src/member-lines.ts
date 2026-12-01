// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeMember, CodeParam, Visibility } from './model';
import { parseTypeExpr } from './type-text';

/**
 * Klassediagrammets medlemslinjer, som importen skriver og generatorerne læser:
 *
 *     {static} + navn: Type            attribut (felt eller property)
 *     {abstract} # beregn(a: int, b: int = 0): decimal     operation
 *     + Klasse(navn: string)           konstruktør (ingen returtype)
 *
 * Synlighed: + public, - private, # protected, ~ internal. Typen kan ende på `?` (valgfri).
 */

const SYMBOL: Record<Visibility, string> = {
  public: '+',
  private: '-',
  protected: '#',
  internal: '~',
  'protected internal': '#',
  'private protected': '-',
};

const VISIBILITY: Record<string, Visibility> = {
  '+': 'public',
  '-': 'private',
  '#': 'protected',
  '~': 'internal',
};

const formatParam = (p: CodeParam) => {
  const optional = p.optional && p.defaultValue === null ? '?' : '';
  const type = p.type ? `: ${p.type}` : '';
  return `${p.name}${optional}${type}${p.defaultValue !== null ? ` = ${p.defaultValue}` : ''}`;
};

export function formatMember(m: CodeMember): string {
  const prefix = `${m.isStatic ? '{static} ' : ''}${m.isAbstract ? '{abstract} ' : ''}${SYMBOL[m.visibility]} `;
  if (m.kind === 'method' || m.kind === 'constructor') {
    const ret = m.type && m.kind === 'method' ? `: ${m.type}` : '';
    return `${prefix}${m.name}(${m.params.map(formatParam).join(', ')})${ret}`;
  }
  return `${prefix}${m.name}${m.type ? `: ${m.type}` : ''}`;
}

export interface ParsedMember {
  readonly isOperation: boolean;
  readonly name: string;
  readonly type: string;
  readonly visibility: Visibility;
  readonly isStatic: boolean;
  readonly isAbstract: boolean;
  readonly params: readonly CodeParam[];
}

function splitParams(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('<([{'.includes(ch ?? '')) depth++;
    else if ('>)]}'.includes(ch ?? '')) depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseParam(text: string): CodeParam {
  const [head = '', ...rest] = text.split(/\s=\s/);
  const defaultValue = rest.length > 0 ? rest.join(' = ') : null;
  const colon = head.indexOf(':');
  const rawName = (colon >= 0 ? head.slice(0, colon) : head).trim();
  const type = colon >= 0 ? head.slice(colon + 1).trim() : '';
  const optional = rawName.endsWith('?');
  return {
    name: optional ? rawName.slice(0, -1) : rawName,
    type,
    optional: optional || defaultValue !== null,
    defaultValue,
  };
}

// Bevidst forgrenet: læser alle varianter af en medlemslinje (modifikatorer, attribut/operation).
/** Læser en medlemslinje. Linjer uden `(` er attributter; ellers operationer. */
export function parseMember(line: string): ParsedMember | null {
  let rest = line.trim();
  let isStatic = false;
  let isAbstract = false;
  for (;;) {
    const mod = /^\{(static|abstract)\}\s*/.exec(rest);
    if (!mod) break;
    if (mod[1] === 'static') isStatic = true;
    else isAbstract = true;
    rest = rest.slice(mod[0].length);
  }
  const symbol = rest[0] ?? '';
  const visibility = VISIBILITY[symbol];
  if (visibility) rest = rest.slice(1).trim();
  if (!rest) return null;
  const common = { visibility: visibility ?? 'public', isStatic, isAbstract };
  const open = rest.indexOf('(');
  if (open > 0) {
    const close = rest.lastIndexOf(')');
    if (close > open) {
      const type = /^\s*:\s*(.+)$/.exec(rest.slice(close + 1))?.[1]?.trim() ?? '';
      return {
        ...common,
        isOperation: true,
        name: rest.slice(0, open).trim(),
        type,
        params: splitParams(rest.slice(open + 1, close)).map(parseParam),
      };
    }
  }
  const colon = rest.indexOf(':');
  const name = (colon >= 0 ? rest.slice(0, colon) : rest).trim();
  const type = colon >= 0 ? rest.slice(colon + 1).trim() : '';
  const optional = name.endsWith('?');
  return {
    ...common,
    isOperation: false,
    name: optional ? name.slice(0, -1) : name,
    type: optional && type && !type.endsWith('?') ? `${type}?` : type,
    params: [],
  };
}

/** Typen uden `?` og om den er valgfri; bruges af begge generatorer. */
export function typeParts(type: string) {
  const expr = parseTypeExpr(type);
  return { expr, nullable: expr.nullable };
}
