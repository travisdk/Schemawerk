// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Mellemleddet mellem diagrammet og tekstformaterne: elementer, grænser og relationer med alias.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import type { BoundaryKind, Shape } from './constants';
import { BOTH, COMPONENT, CONTAINER, LINE, PERSON, SYSTEM } from './constants';
import { isLegendOn } from './legend';
import {
  boundaryKindOf,
  descriptionOf,
  isBoundary,
  isElement,
  shapeOf,
  techOf,
  zoneOf,
  isExternal,
} from './model';
import { textOf } from './text';

export type ElementKind = 'person' | 'system' | 'container' | 'component';

export interface TextElement {
  readonly tag: 'element';
  readonly kind: ElementKind;
  readonly alias: string;
  readonly name: string;
  readonly technology: string;
  readonly description: string;
  readonly external: boolean;
  readonly shape: Shape;
}

export interface TextBoundary {
  readonly tag: 'boundary';
  readonly alias: string;
  readonly kind: BoundaryKind;
  readonly name: string;
  readonly items: readonly TextItem[];
}

export type TextItem = TextElement | TextBoundary;

export interface TextRelation {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly technology: string;
  readonly both: boolean;
  /** Om linjen er en ren linje uden pil (eksporteres som pil). */
  readonly plain: boolean;
}

export interface TextDiagram {
  readonly title: string;
  readonly legend: boolean;
  readonly items: readonly TextItem[];
  readonly relations: readonly TextRelation[];
}

const KIND_OF: Readonly<Record<string, ElementKind>> = {
  [PERSON]: 'person',
  [SYSTEM]: 'system',
  [CONTAINER]: 'container',
  [COMPONENT]: 'component',
};

/**
 * Samme rækkefølge som importen opretter dem i (grænser og personer først, komponenter sidst), så
 * en eksport og en ny eksport af importen giver den samme tekst.
 */
export function rankOfItem(item: TextItem): number {
  if (item.tag === 'element')
    return item.kind === 'container' ? 3 : item.kind === 'component' ? 5 : 1;
  if (item.kind === 'enterprise') return 0;
  return item.kind === 'system' ? 2 : 4;
}

const slug = (text: string) => {
  const ascii = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/æ/gi, 'ae')
    .replace(/ø/gi, 'oe')
    .replace(/å/gi, 'aa')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return /^[0-9]/.test(ascii) || ascii === '' ? `c_${ascii}` : ascii;
};

/** Et unikt alias pr. element, afledt af navnet (ASCII, understreg mellem ord). */
function aliasesOf(doc: DiagramDocument): Map<string, string> {
  const used = new Set<string>();
  const aliases = new Map<string, string>();
  for (const node of doc.nodes) {
    if (!isElement(node) && !isBoundary(node)) continue;
    const base = slug(node.text) || slug(node.type.replace('c4.', ''));
    let alias = base;
    for (let n = 2; used.has(alias); n++) alias = `${base}_${n}`;
    used.add(alias);
    aliases.set(node.id, alias);
  }
  return aliases;
}

function elementOf(node: DiagramNode, alias: string): TextElement {
  return {
    tag: 'element',
    kind: KIND_OF[node.type] ?? 'system',
    alias,
    name: node.text,
    technology: techOf(node),
    description: descriptionOf(node),
    external: isExternal(node),
    shape: shapeOf(node),
  };
}

/** Eksportens tekst pr. element: fjerner skjulte forskelle, så en ny import giver det samme. */
export function diagramOf(doc: DiagramDocument): TextDiagram {
  const aliases = aliasesOf(doc);
  const boundaries = new Set(doc.nodes.filter(isBoundary).map((n) => n.id));
  const inZone = (zone: string | null) =>
    doc.nodes.filter((n) => {
      if (!isElement(n) && !isBoundary(n)) return false;
      const parent = zoneOf(n);
      const effective = parent && boundaries.has(parent) ? parent : null;
      return effective === zone;
    });
  const build = (zone: string | null): TextItem[] =>
    inZone(zone)
      .map((node) => {
        const alias = aliases.get(node.id) ?? node.id;
        if (!isBoundary(node)) return elementOf(node, alias);
        return {
          tag: 'boundary' as const,
          alias,
          kind: boundaryKindOf(node),
          name: node.text,
          items: build(node.id),
        };
      })
      .sort((a, b) => rankOfItem(a) - rankOfItem(b));
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const relations = doc.edges.flatMap((edge): TextRelation[] => {
    const from = aliases.get(edge.source);
    const to = aliases.get(edge.target);
    if (!from || !to || !isElement(nodes.get(edge.source)) || !isElement(nodes.get(edge.target)))
      return [];
    const technology = textOf(edge, 'technology');
    const full = textOf(edge, 'label');
    const suffix = ` [${technology}]`;
    const label = !technology
      ? full
      : full === suffix.trim()
        ? ''
        : full.endsWith(suffix)
          ? full.slice(0, -suffix.length)
          : full;
    return [{ from, to, label, technology, both: edge.type === BOTH, plain: edge.type === LINE }];
  });
  return {
    title: doc.metadata.title ?? '',
    legend: isLegendOn(doc),
    items: build(null),
    relations,
  };
}

/** Typen en tekst kan ende i: elementerne i en sammenhæng, med udtrækket af niveauet. */
export function levelOfDiagram(
  diagram: TextDiagram,
): 'C4_Context' | 'C4_Container' | 'C4_Component' {
  const kinds = new Set<string>();
  const walk = (items: readonly TextItem[]) => {
    for (const item of items) {
      if (item.tag === 'element') kinds.add(item.kind);
      else walk(item.items);
    }
  };
  walk(diagram.items);
  if (kinds.has('component')) return 'C4_Component';
  if (kinds.has('container')) return 'C4_Container';
  return 'C4_Context';
}
