// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ImportResult } from '@schemawerk/core';
import { mermaidHeader, readMermaid } from '@schemawerk/diagram-common';
import { emptyAttribute, type Attribute } from './entity';
import { ModelBuilder } from './builder';
import { indexLine } from './indexes';
import { documentToModel } from './model';
import { cardinalityToken, unquote } from './notation';

/**
 * Mermaid erDiagram. Entiteter med attributter (`type navn PK, FK, UK
 * "kommentar"`) og relationer i crow's foot (`A ||--o{ B : "tekst"`, `..` for
 * ikke-identificerende). Mermaid kan ikke udtrykke påkrævet/valgfri,
 * standardværdier eller hvilken relation en fremmednøgle hører til; ved
 * import kobles fremmednøgler ud fra navnene. Mermaid har heller ingen indekser ud over UK på en
 * kolonne; sammensatte og filtrerede indekser skrives som kommentarer (`%% unique index Navn (A, B)
 * where …`), som Mermaid ignorerer og Schemawerk læser igen.
 */

const SIMPLE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const name = (value: string) => (SIMPLE.test(value) ? value : `"${value.replace(/"/g, "'")}"`);
/** Mermaid-typer er ét ord; mellemrum bliver til _. */
const typeWord = (type: string) => type.trim().replace(/\s+/g, '_') || 'string';

function attributeLine(a: Attribute): string {
  const keys = [a.pk ? 'PK' : '', a.fk ? 'FK' : '', a.unique ? 'UK' : ''].filter(Boolean);
  const comment = a.comment ? ` "${a.comment.replace(/"/g, "'")}"` : '';
  return `        ${typeWord(a.type)} ${a.name.replace(/\s+/g, '_')}${keys.length ? ` ${keys.join(', ')}` : ''}${comment}`;
}

export function toMermaidEr(doc: DiagramDocument): string {
  const model = documentToModel(doc);
  const lines = [...mermaidHeader('erDiagram', model.title)];
  for (const entity of model.entities) {
    if (entity.attributes.length === 0 && !entity.indexes?.length) {
      lines.push(`    ${name(entity.name)}`);
      continue;
    }
    lines.push(
      `    ${name(entity.name)} {`,
      ...entity.attributes.map(attributeLine),
      ...(entity.indexes ?? []).map((i) => `        %% ${indexLine(i)}`),
      '    }',
    );
  }
  for (const r of model.relations) {
    const line = r.identifying ? '--' : '..';
    const left = cardinalityToken(r.sourceCardinality, 'left');
    const right = cardinalityToken(r.targetCardinality, 'right');
    const label = `"${r.label.replace(/"/g, "'")}"`;
    lines.push(`    ${name(r.source)} ${left}${line}${right} ${name(r.target)} : ${label}`);
  }
  return `${lines.join('\n')}\n`;
}

const ATTRIBUTE = /^(\S+)\s+(\S+)((?:\s*,?\s*(?:PK|FK|UK))*)\s*(?:"([^"]*)")?$/i;

function parseAttributeLine(line: string): Attribute | null {
  const m = ATTRIBUTE.exec(line);
  if (!m?.[1] || !m[2]) return null;
  const keys = (m[3] ?? '').toUpperCase();
  const pk = /\bPK\b/.test(keys);
  return {
    ...emptyAttribute(m[2], m[1]),
    pk,
    fk: /\bFK\b/.test(keys),
    unique: /\bUK\b/.test(keys),
    nullable: !pk,
    comment: m[4] ?? null,
  };
}

const BLOCK = /^("[^"]*"|[^\s"{]+(?:\[[^\]]*\])?)\s*\{\s*(\})?$/;
const LONE_ENTITY = /^("[^"]*"|[A-Za-z_][\w-]*)$/;

/** Læser Mermaid erDiagram. Ukendte linjer springes over med en advarsel. */
export function fromMermaidEr(text: string): ImportResult {
  const { title, lines } = readMermaid(text, /^erDiagram\b/, /^%%\s*(?:unique\s+)?index\b/i);
  // Et alias (`NAVN["Vist navn"]`) læses som navnet.
  const builder = new ModelBuilder((raw) => unquote(raw.replace(/\[.*\]$/, '')));
  lines.forEach((line, index) => {
    if (builder.open) return builder.blockLine(line, index, parseAttributeLine);
    const block = BLOCK.exec(line);
    if (block?.[1]) {
      const entity = builder.entity(block[1]);
      if (!block[2]) builder.open = entity;
    } else if (LONE_ENTITY.test(line)) builder.entity(line);
    else if (!builder.relation(line)) builder.skip(line, index);
  });
  return builder.finish(title);
}
