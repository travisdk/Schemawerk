// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramNode, JsonObject, JsonValue } from '@schemawerk/core';

/**
 * En entitets indhold. Navnet ligger i node.text, attributterne i
 * node.data.attributes som objekter (felter med standardværdi udelades).
 */
export interface Attribute {
  readonly name: string;
  readonly type: string;
  readonly pk: boolean;
  readonly fk: boolean;
  readonly unique: boolean;
  /** Valgfri (NULL tilladt). Primærnøgler er altid påkrævede. */
  readonly nullable: boolean;
  /** Standardværdi som skrevet (fx `0`, `'ny'`, `CURRENT_TIMESTAMP`). */
  readonly default: string | null;
  readonly comment: string | null;
  /** Relationen (kantens id) fremmednøglen hører til. */
  readonly relation: string | null;
  /** Kolonnen i den anden entitet, fremmednøglen peger på (ellers dens første primærnøgle). */
  readonly references: string | null;
}

export interface EntitySpec {
  readonly name: string;
  readonly attributes: readonly Attribute[];
}

export const emptyAttribute = (name: string, type = ''): Attribute => ({
  name,
  type,
  pk: false,
  fk: false,
  unique: false,
  nullable: true,
  default: null,
  comment: null,
  relation: null,
  references: null,
});

const text = (v: unknown) => (typeof v === 'string' ? v : null);

function readAttribute(value: unknown): Attribute | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  const name = text(o.name);
  if (!name) return null;
  const pk = o.pk === true;
  return {
    ...emptyAttribute(name, text(o.type) ?? ''),
    pk,
    fk: o.fk === true,
    unique: o.unique === true,
    nullable: !pk && o.nullable !== false,
    default: text(o.default),
    comment: text(o.comment),
    relation: text(o.relation),
    references: text(o.references),
  };
}

export function attributesOf(node: DiagramNode): Attribute[] {
  const list = node.data.attributes;
  return Array.isArray(list)
    ? list.map(readAttribute).filter((a): a is Attribute => a !== null)
    : [];
}

export function entitySpecOf(node: DiagramNode): EntitySpec {
  return { name: node.text, attributes: attributesOf(node) };
}

/** Attributten som JSON til dokumentet: kun felter der afviger fra standard. */
export function attributeJson(a: Attribute): JsonObject {
  const result: Record<string, JsonValue> = { name: a.name, type: a.type };
  if (a.pk) result.pk = true;
  if (a.fk) result.fk = true;
  if (a.unique) result.unique = true;
  if (!a.pk && !a.nullable) result.nullable = false;
  if (a.default !== null) result.default = a.default;
  if (a.comment !== null) result.comment = a.comment;
  if (a.relation !== null) result.relation = a.relation;
  if (a.references !== null) result.references = a.references;
  return result;
}

/**
 * Tekstformen for én attribut i redigeringsformularen:
 *
 *     navn: type PK FK UQ NN = standard -- kommentar
 *
 * PK primærnøgle, FK fremmednøgle, UQ unik, NN påkrævet (NOT NULL).
 * Formen læses tolerant: også PRIMARY KEY, UNIQUE, NOT NULL, NULL og ? (valgfri).
 */
export function formatAttribute(a: Attribute): string {
  const flags = [
    a.pk ? 'PK' : '',
    a.fk ? 'FK' : '',
    a.unique ? 'UQ' : '',
    !a.pk && !a.nullable ? 'NN' : '',
  ].filter(Boolean);
  const head = a.type ? `${a.name}: ${a.type}` : a.name;
  const tail = [
    ...flags,
    a.default !== null ? `= ${a.default}` : '',
    a.comment !== null ? `-- ${a.comment}` : '',
  ].filter(Boolean);
  return [head, ...tail].join(' ');
}

const FLAGS: Record<string, (a: Mutable) => void> = {
  pk: (a) => (a.pk = true),
  'primary key': (a) => (a.pk = true),
  fk: (a) => (a.fk = true),
  'foreign key': (a) => (a.fk = true),
  uq: (a) => (a.unique = true),
  unique: (a) => (a.unique = true),
  nn: (a) => (a.nullable = false),
  'not null': (a) => (a.nullable = false),
  null: (a) => (a.nullable = true),
  '?': (a) => (a.nullable = true),
};

type Mutable = { -readonly [K in keyof Attribute]: Attribute[K] };

/** Skærer et mønster af enden af teksten: (resten, det fundne) eller null. */
function cut(text: string, pattern: RegExp): [string, string] | null {
  const match = pattern.exec(text);
  return match ? [text.slice(0, match.index).trim(), match[1]?.trim() ?? ''] : null;
}

/** Markeringer til sidst på linjen (også flere ord, fx NOT NULL); returnerer resten. */
function takeFlags(text: string, a: Mutable): string {
  let rest = text;
  for (;;) {
    const found = cut(
      ` ${rest}`,
      /\s+(primary key|foreign key|not null|pk|fk|uq|unique|nn|null|\?)$/i,
    );
    if (!found) return rest;
    FLAGS[found[1].toLowerCase()]?.(a);
    rest = found[0];
  }
}

/** Læser én linje i formen ovenfor. null for en tom linje. */
export function parseAttribute(line: string): Attribute | null {
  const a: Mutable = { ...emptyAttribute('') };
  let rest = line.trim();
  const comment = cut(rest, /\s*--\s?(.*)$/);
  if (comment) [rest, a.comment] = [comment[0], comment[1] || null];
  const fallback = cut(rest, /\s*=\s*(.+)$/);
  if (fallback) [rest, a.default] = fallback;
  rest = takeFlags(rest, a);
  const colon = rest.indexOf(':');
  a.name = (colon >= 0 ? rest.slice(0, colon) : rest).trim();
  // Et kolon til sidst (`string:`) er ikke en del af typen.
  a.type = (colon >= 0 ? rest.slice(colon + 1).trim() : '').replace(/:+$/, '').trim();
  if (a.pk) a.nullable = false;
  return a.name ? a : null;
}
