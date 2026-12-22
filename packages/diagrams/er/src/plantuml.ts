// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ImportResult } from '@schemawerk/core';
import { emptyAttribute, type Attribute } from './entity';
import { ModelBuilder } from './builder';
import { indexLine } from './indexes';
import { documentToModel } from './model';
import { cardinalityToken, unquote } from './notation';

/**
 * PlantUML ER (IE-notation). Entiteter som `entity "Navn" as alias { … }`,
 * attributter som `* navn : type <<PK>>` (`*` = påkrævet; PK, FK og UQ som
 * stereotyper; `= standard` efter typen), en `--`-linje efter
 * primærnøglerne, og relationer i crow's foot (`a ||--o{ b : tekst`, `..`
 * for ikke-identificerende). Kommentarer og hvilken relation en fremmednøgle
 * hører til, kan ikke udtrykkes; fremmednøgler kobles ud fra navnene. Indekser (sammensatte, filtrerede
 * og ikke-unikke) står som tekstlinjer efter en `..`-linje: `unique index Navn (A, B) where …`.
 */

const SIMPLE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const alias = (name: string, used: Map<string, string>) => {
  const base = name.replace(/[^A-Za-z0-9_]+/g, '_').replace(/^(\d)/, '_$1') || 'entity';
  let candidate = base;
  for (let i = 2; [...used.values()].includes(candidate); i++) candidate = `${base}_${i}`;
  used.set(name, candidate);
  return candidate;
};

function attributeLine(a: Attribute): string {
  const keys = [a.pk ? '<<PK>>' : '', a.fk ? '<<FK>>' : '', a.unique ? '<<UQ>>' : ''];
  const fallback = a.default !== null ? ` = ${a.default}` : '';
  const type = a.type ? ` : ${a.type}${fallback}` : fallback ? ` :${fallback}` : '';
  const stereo = keys.filter(Boolean).join(' ');
  return `  ${a.nullable ? '' : '* '}${a.name}${type}${stereo ? ` ${stereo}` : ''}`;
}

export function toPlantUmlEr(doc: DiagramDocument): string {
  const model = documentToModel(doc);
  const lines = ['@startuml', 'hide circle', 'skinparam linetype ortho'];
  if (model.title) lines.push(`title ${model.title}`);
  const aliases = new Map<string, string>();
  for (const entity of model.entities) {
    const a = alias(entity.name, aliases);
    const head = SIMPLE.test(entity.name) && a === entity.name ? a : `"${entity.name}" as ${a}`;
    const keys = entity.attributes.filter((x) => x.pk);
    // Skillelinjen står kun efter primærnøglerne, når de står først (rækkefølgen bevares).
    const keysFirst = keys.length > 0 && entity.attributes.slice(0, keys.length).every((x) => x.pk);
    lines.push(`entity ${head} {`);
    entity.attributes.forEach((x, i) => {
      if (keysFirst && i === keys.length) lines.push('  --');
      lines.push(attributeLine(x));
    });
    if (entity.indexes?.length) {
      lines.push('  ..');
      for (const i of entity.indexes) lines.push(`  ${indexLine(i)}`);
    }
    lines.push('}');
  }
  for (const r of model.relations) {
    const line = r.identifying ? '--' : '..';
    const left = cardinalityToken(r.sourceCardinality, 'left');
    const right = cardinalityToken(r.targetCardinality, 'right');
    const label = r.label ? ` : ${r.label}` : '';
    lines.push(`${aliases.get(r.source)} ${left}${line}${right} ${aliases.get(r.target)}${label}`);
  }
  lines.push('@enduml');
  return `${lines.join('\n')}\n`;
}

const ATTRIBUTE =
  /^(\*\s*)?([^:<=]+?)\s*(?::\s*([^<=]*?))?\s*(?:=\s*([^<]*?))?\s*((?:<<\s*\w+\s*>>\s*)*)$/;

function parseAttributeLine(line: string): Attribute | null {
  const m = ATTRIBUTE.exec(line);
  const attributeName = m?.[2]?.trim();
  if (!m || !attributeName) return null;
  const keys = (m[5] ?? '').toUpperCase();
  const pk = /<<\s*PK\s*>>/.test(keys);
  return {
    ...emptyAttribute(unquote(attributeName), (m[3] ?? '').trim()),
    pk,
    fk: /<<\s*FK\s*>>/.test(keys),
    unique: /<<\s*(UQ|UK|UNIQUE)\s*>>/.test(keys),
    nullable: !pk && !m[1],
    default: m[4]?.trim() || null,
  };
}

const ENTITY = /^entity\s+("[^"]*"|[^\s{"]+)(?:\s+as\s+(\S+?))?\s*(?:<<[^>]*>>\s*)?\{?\s*(\})?$/i;
const IGNORED =
  /^(?:@startuml|@enduml|hide\b|show\b|skinparam\b|left to right\b|top to bottom\b|!)/i;

const SEPARATOR = /^(-{2,}|\.{2,}|={2,}|_{2,})/;
const DIRECTION = /-(?:up|down|left|right|u|d|l|r)-/i;

/** Læser PlantUML ER. Ukendte linjer springes over med en advarsel. */
export function fromPlantUmlEr(text: string): ImportResult {
  const byAlias = new Map<string, string>();
  const builder = new ModelBuilder((raw) => byAlias.get(raw) ?? unquote(raw));
  let title = '';
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .forEach((raw, index) => {
      const line = raw.trim();
      if (!line || line.startsWith("'") || IGNORED.test(line)) return;
      if (builder.open) {
        if (!SEPARATOR.test(line)) builder.blockLine(line, index, parseAttributeLine);
        return;
      }
      const titled = /^title\s+(.+)$/i.exec(line);
      const e = ENTITY.exec(line);
      if (titled?.[1]) title = titled[1].trim();
      else if (e?.[1]) {
        if (e[2]) byAlias.set(e[2], unquote(e[1]));
        const entity = builder.entity(e[1]);
        if (line.includes('{') && !e[3]) builder.open = entity;
      } else if (!builder.relation(line.replace(DIRECTION, '--'))) builder.skip(line, index);
    });
  return builder.finish(title);
}
