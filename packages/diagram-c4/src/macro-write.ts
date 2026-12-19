// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Skriver elementer, grænser og relationer som makroer. C4-PlantUML og Mermaid C4 bruger de samme navne.
import type { TextDiagram, TextItem, TextRelation } from './text-model';

export interface Quoting {
  /** Erstatter tegn der ikke kan stå i en streng i formatet. */
  readonly quote: (text: string) => string;
}

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();

/** En tekst i anførselstegn, eller tomt (så den tomme argumentet udelades til sidst). */
const optional = (q: Quoting, text: string) => (oneLine(text) ? q.quote(oneLine(text)) : '');

function elementMacro(item: Extract<TextItem, { tag: 'element' }>): string {
  const ext = item.external ? '_Ext' : '';
  switch (item.kind) {
    case 'person':
      return `Person${ext}`;
    case 'system':
      return `System${ext}`;
    case 'container': {
      const shape = item.shape === 'database' ? 'Db' : item.shape === 'queue' ? 'Queue' : '';
      return `Container${shape}${ext}`;
    }
    case 'component':
      return `Component${ext}`;
  }
}

const BOUNDARY_MACRO = {
  enterprise: 'Enterprise_Boundary',
  system: 'System_Boundary',
  container: 'Container_Boundary',
} as const;

/** Argumenterne, uden de tomme til sidst. */
function args(values: readonly string[]): string {
  let last = values.length;
  while (last > 0 && values[last - 1] === '') last--;
  return values.slice(0, last).join(', ');
}

function elementLine(
  item: Extract<TextItem, { tag: 'element' }>,
  q: Quoting,
  indent: string,
): string {
  const name = q.quote(oneLine(item.name));
  const description = optional(q, item.description);
  const values =
    item.kind === 'person' || item.kind === 'system'
      ? [item.alias, name, description]
      : [item.alias, name, optional(q, item.technology), description];
  return `${indent}${elementMacro(item)}(${args(values)})`;
}

function itemLines(items: readonly TextItem[], q: Quoting, indent: string): string[] {
  return items.flatMap((item) => {
    if (item.tag === 'element') return [elementLine(item, q, indent)];
    const head = `${indent}${BOUNDARY_MACRO[item.kind]}(${args([item.alias, q.quote(oneLine(item.name))])}) {`;
    return [head, ...itemLines(item.items, q, `${indent}    `), `${indent}}`];
  });
}

function relationLine(relation: TextRelation, q: Quoting): string {
  const macro = relation.both ? 'BiRel' : 'Rel';
  const values = [
    relation.from,
    relation.to,
    optional(q, relation.label),
    optional(q, relation.technology),
  ];
  return `${macro}(${args(values)})`;
}

/** Elementerne, grænserne og relationerne, med indrykning. */
export function macroLines(diagram: TextDiagram, q: Quoting): string[] {
  return [...itemLines(diagram.items, q, ''), ...diagram.relations.map((r) => relationLine(r, q))];
}
