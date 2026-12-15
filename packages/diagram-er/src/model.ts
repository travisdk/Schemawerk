// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
} from '@schemawerk/core';
import { arrangeEr } from './arrange';
import {
  ENTITY_NODE,
  ER_TYPE_ID,
  IDENTIFYING,
  NON_IDENTIFYING,
  type Cardinality,
} from './constants';
import { fkChildEnd } from './relations';
import { guessForeignKey } from './fk-guess';
import { uniqueAttributes } from './names';
import { attributeJson, attributesOf, type Attribute } from './entity';
import { indexJson, indexesOf, splitIndexes, type EntityIndex } from './indexes';
import { cardinalitiesOf } from './layout';
import { t } from './messages';

/**
 * Fælles mellemmodel for tekstformaterne (Mermaid, PlantUML, SQL): entiteter
 * med attributter og relationer, hvor en fremmednøgle angives med navne i
 * stedet for id'er. Importørerne bygger en model, og `modelToDocument` laver
 * dokumentet (med arrangering); eksportørerne læser `documentToModel`.
 */

export interface ModelEntity {
  readonly name: string;
  readonly attributes: readonly Attribute[];
  /** Indekser ud over de unikke enkeltkolonner (som er attributternes UQ). */
  readonly indexes?: readonly EntityIndex[];
}

export interface ModelForeignKey {
  /** Hvilken ende der har fremmednøglen. */
  readonly side: 'source' | 'target';
  readonly columns: readonly string[];
  /** Kolonnerne i den anden ende, der peges på (samme rækkefølge). */
  readonly references: readonly string[];
}

export interface ModelRelation {
  readonly source: string;
  readonly target: string;
  readonly sourceCardinality: Cardinality;
  readonly targetCardinality: Cardinality;
  readonly identifying: boolean;
  readonly label: string;
  readonly foreignKey: ModelForeignKey | null;
  /** Sletteadfærd (EF Core `DeleteBehavior`: `Cascade`, `Restrict`, `SetNull` …), hvis den er angivet. */
  readonly onDelete?: string;
}

/** Sletteadfærden EF Core vælger selv: kaskade for påkrævede relationer, ellers `ClientSetNull`. */
const defaultOnDelete = (r: Pick<ModelRelation, 'targetCardinality'>) =>
  r.targetCardinality === 'one' ? 'Cascade' : 'ClientSetNull';

/** Teksten på relationen: navnet, ellers en sletteadfærd der afviger fra standarden. */
const shownLabel = (r: ModelRelation) =>
  r.label || (r.onDelete && r.onDelete !== defaultOnDelete(r) ? `on delete ${r.onDelete}` : '');
const ON_DELETE_LABEL = /^on delete (\w+)$/;

export interface ErModel {
  readonly title: string;
  readonly entities: readonly ModelEntity[];
  readonly relations: readonly ModelRelation[];
}

/** Første primærnøgle (eller første attribut) i en entitet; fremmednøglers standardmål. */
export function primaryKeys(entity: ModelEntity): string[] {
  return entity.attributes.filter((a) => a.pk).map((a) => a.name);
}

export function documentToModel(doc: DiagramDocument): ErModel {
  const entities = doc.nodes.filter((n) => n.type === ENTITY_NODE);
  const byId = new Map(entities.map((n) => [n.id, n]));
  const relations: ModelRelation[] = [];
  for (const edge of doc.edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) continue;
    const { source: sc, target: tc } = cardinalitiesOf(edge);
    relations.push({
      source: source.text,
      target: target.text,
      sourceCardinality: sc,
      targetCardinality: tc,
      identifying: edge.type === IDENTIFYING,
      label: nameOf(edge.data.label),
      foreignKey: foreignKeyOf(edge, source, target),
      ...(typeof edge.data.onDelete === 'string' ? { onDelete: edge.data.onDelete } : {}),
    });
  }
  return {
    title: doc.metadata.title,
    entities: entities.map((n) => {
      const indexes = indexesOf(n);
      return { name: n.text, attributes: attributesOf(n), ...(indexes.length ? { indexes } : {}) };
    }),
    relations,
  };
}

/** Relationens navn; den viste sletteadfærd (`on delete cascade`) er ikke et navn. */
const nameOf = (label: unknown) =>
  typeof label === 'string' && !ON_DELETE_LABEL.test(label) ? label : '';

/**
 * Fremmednøglen i en relation: den der er koblet i diagrammet; ellers den FK-kolonne i børnetabellen,
 * hvis navn svarer til forælderen (ældre filer, og relationer tegnet før koblingen fandtes).
 */
function foreignKeyOf(
  edge: DiagramEdge,
  source: DiagramNode,
  target: DiagramNode,
): ModelForeignKey | null {
  const explicit = linkedForeignKey(edge.id, source, target);
  if (explicit) return explicit;
  const side = fkChildEnd(edge);
  const [child, parent] = side === 'source' ? [source, target] : [target, source];
  const guess = guessForeignKey(child, parent, edge.id);
  return guess ? { side, columns: guess.columns, references: guess.references } : null;
}

function linkedForeignKey(
  edgeId: string,
  source: DiagramNode,
  target: DiagramNode,
): ModelForeignKey | null {
  for (const [side, holder, other] of [
    ['source', source, target],
    ['target', target, source],
  ] as const) {
    const linked = attributesOf(holder).filter((a) => a.relation === edgeId);
    if (linked.length === 0) continue;
    const keys = attributesOf(other)
      .filter((a) => a.pk)
      .map((a) => a.name);
    return {
      side,
      columns: linked.map((a) => a.name),
      references: linked.map((a, i) => a.references ?? keys[i] ?? keys[0] ?? 'id'),
    };
  }
  return null;
}

/** Entitetsnavne skal være unikke; en senere med samme navn springes over. */
function uniqueEntities(model: ErModel): ErModel {
  const seen = new Set<string>();
  const entities = model.entities.filter((e) => {
    const key = e.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...model, entities };
}

type Links = Map<string, Map<string, { relation: string; references: string }>>;

/** For hver entitet (navn) og kolonne: relationen (kantens id) og kolonnen der peges på. */
function foreignKeyLinks(model: ErModel, edgeIds: readonly string[]): Links {
  const links: Links = new Map();
  model.relations.forEach((r, i) => {
    const fk = r.foreignKey;
    if (!fk) return;
    const holder = (fk.side === 'source' ? r.source : r.target).toLowerCase();
    const map = links.get(holder) ?? new Map();
    fk.columns.forEach((column, c) =>
      map.set(column.toLowerCase(), {
        relation: edgeIds[i] ?? '',
        references: fk.references[c] ?? '',
      }),
    );
    links.set(holder, map);
  });
  return links;
}

function entityNode(entity: ModelEntity, id: string, links: Links): DiagramNode {
  const own = links.get(entity.name.toLowerCase());
  const split = splitIndexes(uniqueAttributes(entity.attributes), entity.indexes ?? []);
  const attributes = split.attributes.map((a) => {
    const link = own?.get(a.name.toLowerCase());
    const linked = link
      ? { ...a, fk: true, relation: link.relation, references: link.references || null }
      : a;
    return attributeJson(linked);
  });
  const indexes = split.indexes.map(indexJson);
  const data = { x: 0, y: 0, attributes, ...(indexes.length ? { indexes } : {}) };
  return { id, type: ENTITY_NODE, text: entity.name, data };
}

/** Laver dokumentet fra en model: nye id'er, koblede fremmednøgler og en pæn placering. */
export function modelToDocument(input: ErModel): DiagramDocument {
  const model = uniqueEntities(input);
  const ids = new Map(model.entities.map((e) => [e.name.toLowerCase(), createId('n')]));
  const idOf = (name: string) => ids.get(name.toLowerCase());
  const edgeIds = model.relations.map(() => createId('e'));
  const links = foreignKeyLinks(model, edgeIds);
  const nodes = model.entities.map((e) => entityNode(e, idOf(e.name) ?? createId('n'), links));
  const edges = model.relations.flatMap((r, i) => {
    const source = idOf(r.source);
    const target = idOf(r.target);
    if (!source || !target) return [];
    const data = {
      sourceCardinality: r.sourceCardinality,
      targetCardinality: r.targetCardinality,
      ...(shownLabel(r) ? { label: shownLabel(r) } : {}),
      ...(r.onDelete ? { onDelete: r.onDelete } : {}),
    };
    const type = r.identifying ? IDENTIFYING : NON_IDENTIFYING;
    return [{ id: edgeIds[i] ?? createId('e'), type, source, target, data }];
  });
  const doc = createDocument({
    id: createId('doc'),
    diagramType: ER_TYPE_ID,
    title: model.title || t('type.importedTitle'),
    nodes,
    edges,
  });
  const positions = arrangeEr(doc);
  const placed = (n: DiagramNode) => ({ ...n, data: { ...n.data, ...positions.get(n.id) } });
  return { ...doc, nodes: doc.nodes.map(placed) };
}

/** Navnet uden tegn og uden flertals-s, så `orders` og `order_id` passer sammen. */
const bare = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/(?:ies|es|s)$/, '');

/**
 * Kobler fremmednøgler til relationer ud fra navne, for formater der ikke
 * selv angiver koblingen (Mermaid, PlantUML): en FK-attribut i den ene ende,
 * hvis navn begynder med den anden entitets navn (fx `customer_id` og
 * CUSTOMER, `order_id` og ORDERS). Har entiteten kun én relation, kobles dens FK-attributter til den.
 */
export function linkForeignKeysByName(model: ErModel): ErModel {
  const byName = new Map(model.entities.map((e) => [e.name.toLowerCase(), e]));
  const used = new Set<string>();
  const count = (name: string) =>
    model.relations.filter((r) => r.source === name || r.target === name).length;
  const relations = model.relations.map((r) => {
    if (r.foreignKey) return r;
    for (const side of ['source', 'target'] as const) {
      const holder = byName.get((side === 'source' ? r.source : r.target).toLowerCase());
      const other = byName.get((side === 'source' ? r.target : r.source).toLowerCase());
      if (!holder || !other || holder === other) continue;
      const free = holder.attributes.filter((a) => a.fk && !used.has(`${holder.name}.${a.name}`));
      const named = free.filter((a) => bare(a.name).startsWith(bare(other.name)));
      const columns = named.length > 0 ? named : count(holder.name) === 1 ? free : [];
      if (columns.length === 0) continue;
      for (const a of columns) used.add(`${holder.name}.${a.name}`);
      const keys = primaryKeys(other);
      return {
        ...r,
        foreignKey: {
          side,
          columns: columns.map((a) => a.name),
          references: columns.map((_, i) => keys[i] ?? keys[0] ?? 'id'),
        },
      };
    }
    return r;
  });
  return { ...model, relations };
}
