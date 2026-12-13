// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode } from '@schemawerk/core';

/** En klasses indhold. Navnet ligger i node.text, resten i node.data. */
export interface ClassSpec {
  readonly name: string;
  readonly stereotype: string | null;
  /** Skjulte basisklasser, der vises som stereotype (`hiddenBases`); eksporteres ikke. */
  readonly bases?: readonly string[];
  readonly attributes: readonly string[];
  readonly operations: readonly string[];
}

/** Stereotypen som den vises: skjulte basisklasser først, derefter egen stereotype. Null uden. */
export function stereotypeLabelOf(spec: ClassSpec): string | null {
  const parts = [...(spec.bases ?? []), ...(spec.stereotype ? [spec.stereotype] : [])];
  return parts.length > 0 ? parts.join(', ') : null;
}

const STEREOTYPE_LINE = /^(?:«|<<)\s*(.*?)\s*(?:»|>>)$/;
const SEPARATOR = /^-{2,}$/;

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export function classSpecOf(node: DiagramNode): ClassSpec {
  const stereotype =
    typeof node.data.stereotype === 'string' && node.data.stereotype ? node.data.stereotype : null;
  return {
    name: node.text,
    stereotype,
    ...(strings(node.data.hiddenBases).length > 0 ? { bases: strings(node.data.hiddenBases) } : {}),
    attributes: strings(node.data.attributes),
    operations: strings(node.data.operations),
  };
}

/** Normaliserer stereotyper: "enum" bliver til "enumeration", tomme fjernes. */
export function normalizeStereotype(value: string | null | undefined): string | null {
  const s = value?.trim().replace(/^«|»$/g, '').trim() ?? '';
  if (!s) return null;
  return s.toLowerCase() === 'enum' ? 'enumeration' : s;
}

const isOperation = (line: string) => line.includes('(');

/**
 * Tekstformen der redigeres i lærredet:
 *
 *     «interface»        (valgfri)
 *     Navn
 *     --
 *     + attribut: Type
 *     --
 *     + operation(): Type
 *
 * Uden "--"-linjer sorteres medlemmerne automatisk: linjer med parentes er
 * operationer, resten attributter.
 */
export function formatClassText(spec: ClassSpec): string {
  const lines: string[] = [];
  if (spec.stereotype) lines.push(`«${spec.stereotype}»`);
  lines.push(spec.name, '--', ...spec.attributes, '--', ...spec.operations);
  return lines.join('\n');
}

export function parseClassText(text: string): ClassSpec {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim());
  const sections: string[][] = [[]];
  const hasSeparators = lines.some((l) => SEPARATOR.test(l));
  for (const line of lines) {
    if (hasSeparators && SEPARATOR.test(line)) sections.push([]);
    else sections[sections.length - 1]?.push(line);
  }
  const header = (sections[0] ?? []).filter(Boolean);
  let stereotype: string | null = null;
  let name = '';
  const extra: string[] = [];
  for (const line of header) {
    const match = STEREOTYPE_LINE.exec(line);
    if (match && !name && stereotype === null) stereotype = normalizeStereotype(match[1]);
    else if (!name) name = line;
    else extra.push(line);
  }
  if (!hasSeparators) {
    return {
      name,
      stereotype,
      attributes: extra.filter((l) => !isOperation(l)),
      operations: extra.filter(isOperation),
    };
  }
  const attributes = [...extra, ...(sections[1] ?? [])].filter(Boolean);
  const operations = sections.slice(2).flat().filter(Boolean);
  return { name, stereotype, attributes, operations };
}
