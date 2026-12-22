// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { JsonObject, DiagramEdge } from '@schemawerk/core';

export interface ElementText {
  readonly name: string;
  readonly technology: string;
  readonly description: string;
}

/** Et felt fra et elements eller en kants data, som tekst (tomt, hvis det ikke er tekst). */
export const textOf = (item: { readonly data: JsonObject }, key: string): string =>
  typeof item.data[key] === 'string' ? (item.data[key] as string) : '';

const field = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function parseObject(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Teksten fra elementets formular (JSON med name, technology og description) eller ren tekst:
 * navnet på første linje, beskrivelsen derefter.
 */
export function splitText(value: string): ElementText {
  const object = parseObject(value);
  if (object) {
    return {
      name: field(object.name).replace(/\s+/g, ' '),
      technology: field(object.technology),
      description: lines(object.description),
    };
  }
  const [first = '', ...rest] = value.split('\n');
  return {
    name: first.replace(/\s+/g, ' ').trim(),
    technology: '',
    description: rest
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n'),
  };
}

/** Beskrivelsen fra formularen: en tekst med linjer (liste) og tomme linjer ude. */
function lines(value: unknown): string {
  if (Array.isArray(value)) return value.map(field).filter(Boolean).join('\n');
  return field(value);
}

/** Teksten på en relation: beskrivelsen (label) og teknologien. */
export function splitRelation(value: string): { label: string; technology: string } {
  const object = parseObject(value);
  if (object) return { label: field(object.label), technology: field(object.technology) };
  // Ren tekst: "beskrivelse [teknologi]" er samme form som linjens gemte tekst.
  const bracketed = /^(.*?)\s*\[([^[\]]+)\]$/.exec(value.trim());
  if (bracketed)
    return { label: (bracketed[1] ?? '').trim(), technology: (bracketed[2] ?? '').trim() };
  return { label: value.trim(), technology: '' };
}

/** Beskrivelsen uden den teknologi, etiketten slutter med. */
export function descriptionPart(edge: DiagramEdge): string {
  const technology = textOf(edge, 'technology');
  const full = textOf(edge, 'label');
  const suffix = ` [${technology}]`;
  if (!technology) return full;
  if (full === suffix.trim()) return '';
  return full.endsWith(suffix) ? full.slice(0, -suffix.length) : full;
}

/** Etiketten på linjen: beskrivelsen og teknologien i firkantede parenteser efter. */
export function composeLabel(description: string, technology: string): string {
  return technology ? `${description} [${technology}]`.trim() : description;
}
