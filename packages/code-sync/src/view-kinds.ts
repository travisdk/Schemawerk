// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';
import type { ClassKind, Multiplicity } from './view';

/** Hjælpere til at læse klasse- og multiplicitetsdata fra et diagram (delt af view og view-edges). */

export const STEREOTYPE_KIND: Record<string, ClassKind> = {
  interface: 'interface',
  abstract: 'abstract',
  enumeration: 'enum',
  record: 'record',
  struct: 'struct',
};

export const MULTIPLICITY: Record<string, Multiplicity> = {
  '1': '1',
  '0..1': '0..1',
  '*': '0..*',
  '0..*': '0..*',
  '1..*': '1..*',
  n: '0..*',
};

export const isClassNode = (n: DiagramNode) => n.type === 'uml.class';

export function kindOf(node: DiagramNode): ClassKind {
  const stereotype = typeof node.data.stereotype === 'string' ? node.data.stereotype : '';
  return STEREOTYPE_KIND[stereotype] ?? 'class';
}

/** Stereotyper som generatorerne kender; andre kan ikke udtrykkes og får en advarsel. */
export function unknownStereotype(node: DiagramNode): string | null {
  const stereotype = typeof node.data.stereotype === 'string' ? node.data.stereotype : '';
  return stereotype && !(stereotype in STEREOTYPE_KIND) ? stereotype : null;
}

export const multiplicityOf = (text: string | undefined): Multiplicity | null =>
  text === undefined || text.trim() === '' ? null : (MULTIPLICITY[text.trim()] ?? null);

export function nameAndParams(text: string): { name: string; typeParams: string[] } {
  const open = text.indexOf('<');
  if (open < 0) return { name: text, typeParams: [] };
  const inner = text.slice(open + 1, text.lastIndexOf('>'));
  return {
    name: text.slice(0, open),
    typeParams: inner
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean),
  };
}
