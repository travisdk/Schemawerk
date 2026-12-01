// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeType } from './model';
import { parseTypeExpr } from './type-text';

/** Opslag af typer på navn; ved samme navn foretrækkes samme navnerum og så samme fil. */
export class TypeIndex {
  private readonly byName = new Map<string, CodeType[]>();

  constructor(readonly types: readonly CodeType[]) {
    for (const type of types) {
      const list = this.byName.get(type.name) ?? [];
      list.push(type);
      this.byName.set(type.name, list);
    }
  }

  find(name: string, from?: CodeType): CodeType | undefined {
    const candidates = this.byName.get(name);
    if (!candidates || candidates.length === 0) return undefined;
    if (candidates.length === 1 || !from) return candidates[0];
    return (
      candidates.find((c) => c.namespace === from.namespace && c.file === from.file) ??
      candidates.find((c) => c.namespace === from.namespace) ??
      candidates[0]
    );
  }

  /** Typen et typeudtryk (`List<Item>?`) i sidste ende henviser til, hvis den er indlæst. */
  resolveText(text: string, from?: CodeType): CodeType | undefined {
    return this.find(parseTypeExpr(text).name, from);
  }

  /** Er der flere typer med navnet? */
  isAmbiguous(name: string): boolean {
    return (this.byName.get(name)?.length ?? 0) > 1;
  }
}

export type BaseRole = 'extends' | 'implements';

export interface ResolvedBase {
  readonly text: string;
  readonly name: string;
  readonly target: CodeType | undefined;
  readonly role: BaseRole;
}

const looksLikeInterface = (name: string) => /^I[A-Z]/.test(name);

/**
 * Afgør for hver basetype, om den er en arv eller en implementering. TypeScript siger det selv;
 * C# gør ikke, så en indlæst type afgør det, og ellers navnekonventionen `IXxx` (og at den første
 * ukendte base i en klasse er en overklasse).
 */
export function resolveBases(type: CodeType, index: TypeIndex): ResolvedBase[] {
  const explicit = type.implemented;
  const all = [...type.bases, ...(explicit ?? [])];
  return all.map((text, i) => {
    const name = parseTypeExpr(text).name;
    const target = index.find(name, type);
    let role: BaseRole;
    if (explicit !== null) role = i < type.bases.length ? 'extends' : 'implements';
    else if (type.kind === 'interface') role = 'extends';
    else if (target) role = target.kind === 'interface' ? 'implements' : 'extends';
    else
      role =
        looksLikeInterface(name) || (i > 0 && type.kind === 'class') ? 'implements' : 'extends';
    // Interfaces kan i TypeScript udvide interfaces; en klasses `extends` af et interface er en implementering.
    if (role === 'extends' && target?.kind === 'interface' && type.kind !== 'interface')
      role = 'implements';
    return { text, name, target, role };
  });
}
