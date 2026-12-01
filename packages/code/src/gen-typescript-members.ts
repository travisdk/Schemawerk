// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { typescriptType } from './gen-names';
import type { ViewMember } from './view';

/** TypeScript-medlemmer: felter med typer, valgfrie felter ud fra multiplicitet og metoder. */

const VISIBILITY_TS: Record<string, string> = {
  public: '',
  private: 'private ',
  protected: 'protected ',
};

/** Synlighed der findes i TypeScript; `internal` og sammensatte former bliver til offentlig. */
export const tsVisibility = (v: string) => VISIBILITY_TS[v] ?? '';

/** Felttypen ud fra multiplicitet: `T[]`, `[T, ...T[]]`, eller `T` (valgfri ved 0..1). */
export function propertyTypeTs(m: ViewMember): string {
  const base = typescriptType(m.type || 'any');
  switch (m.multiplicity) {
    case '0..*':
      return `${base.replace(/\?$/, '')}[]`;
    case '1..*': {
      const element = base.replace(/\?$/, '');
      return `[${element}, ...${element}[]]`;
    }
    case '0..1':
      return base.endsWith(' | null') ? base : `${base} | null`;
    default:
      return base;
  }
}

/** Ikke-valgfri egenskab i en klasse skal initialiseres; `!` siger til strict-mode at den tildeles senere. */
export function propertyLine(m: ViewMember, indent: string, inInterface: boolean): string {
  const vis = inInterface ? '' : tsVisibility(m.visibility);
  const stat = !inInterface && m.isStatic ? 'static ' : '';
  const abstract = !inInterface && m.isAbstract ? 'abstract ' : '';
  // En nullable egenskab skrives som `navn?: T`, og det læses tilbage som T?.
  const full = propertyTypeTs(m);
  const nullable = full.endsWith(' | null');
  const optional = nullable ? '?' : '';
  const type = nullable ? full.slice(0, -' | null'.length) : full;
  const definite =
    !inInterface && !m.isStatic && !m.isAbstract && !nullable && m.multiplicity !== '0..1'
      ? '!'
      : '';
  return `${indent}${vis}${stat}${abstract}${m.name}${optional}${definite}: ${type};`;
}

export function methodLines(m: ViewMember, indent: string, inInterface: boolean): string[] {
  const vis = inInterface ? '' : tsVisibility(m.visibility);
  const stat = !inInterface && m.isStatic ? 'static ' : '';
  const params = m.params
    .map(
      (p) =>
        `${p.name}${p.optional || p.defaultValue !== null ? '?' : ''}: ${typescriptType(p.type || 'any')}`,
    )
    .join(', ');
  const ret = typescriptType(m.type || 'void');
  const head = `${indent}${vis}${stat}${m.name}(${params}): ${ret}`;
  if (inInterface) return [`${head};`];
  if (m.isAbstract) return [`${indent}${vis}abstract ${m.name}(${params}): ${ret};`];
  return [`${head} {`, `${indent}    throw new Error("Not implemented");`, `${indent}}`];
}
