// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  normalizeIcons,
  normalizeMarkers,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type ElementStyle,
  type ImageAsset,
} from '@schemawerk/core';
import { nodeImage } from '../image';
import { assignSides, buildTree, childrenOf, isCollapsed } from '../tree';
import {
  BRANCH_EDGE,
  MINDMAP_TYPE_ID,
  paletteColor,
  ROOT_NODE,
  TOPIC_NODE,
  type Side,
} from '../constants';
import { freeTopicIds } from '../free';
import { t } from '../messages';
import { normalizeText } from '../commands';

/**
 * Mind mapets indhold som et simpelt træ: tekst, børn, side (for hovedgrene), foldning og farve.
 * Alle mind map-formaterne går gennem denne model, så de kan sammenlignes og bevares ens.
 */

export interface TopicSpec {
  readonly text: string;
  readonly children: readonly TopicSpec[];
  /** Side for hovedgrene (børn af roden); null for resten. */
  readonly side: Side | null;
  readonly collapsed: boolean;
  /** Palet-id (fx "ocean"), eller null. */
  readonly color: string | null;
  /** Billedet der vises i emnet, eller null. */
  readonly image: ImageSpec | null;
  /** Noten (detaljetekst), eller null. */
  readonly note?: string | null;
  /** Ikoner (i rækkefølge) og markører på emnet; tomme hvis der ingen er. */
  readonly icons?: readonly string[];
  readonly markers?: readonly string[];
}

/** Et billede i specen: id'et (fra indholdet), selve billedet og bredden i diagrammet. */
export interface ImageSpec {
  readonly id: string;
  readonly asset: ImageAsset;
  readonly width: number;
}

export interface MindMapSpec {
  readonly title: string;
  readonly root: TopicSpec;
}

/** Ikoner og markører på et element (tomme lister når der ingen er). */
function decorOf(node: DiagramNode | undefined): Pick<TopicSpec, 'icons' | 'markers'> {
  return { icons: normalizeIcons(node?.data.icons), markers: normalizeMarkers(node?.data.markers) };
}

/** Ud fra dokumentet: siderne er dem editoren viser (også når de ikke er gemt eksplicit). */
export function specOf(doc: DiagramDocument): MindMapSpec {
  const tree = buildTree(doc);
  const sides = assignSides(tree);
  const build = (id: string, depth: number): TopicSpec => {
    const node = tree.nodes.get(id);
    const style = doc.styles[id] as ElementStyle | undefined;
    const color = typeof style?.color === 'string' ? style.color : null;
    const image = nodeImage(doc, node);
    const asset = image ? doc.assets?.[image.id] : undefined;
    return {
      text: node?.text ?? '',
      children: childrenOf(tree, id).map((c) => build(c, depth + 1)),
      side: depth === 1 ? (sides.get(id) ?? null) : null,
      collapsed: isCollapsed(node),
      color: paletteColor(color) ? color : null,
      image: image && asset ? { id: image.id, asset, width: image.width } : null,
      note: typeof node?.data.note === 'string' && node.data.note !== '' ? node.data.note : null,
      ...decorOf(node),
    };
  };
  const root = build(tree.rootId, 0);
  return { title: doc.metadata.title, root };
}

/** Bygger et mind map-dokument af specen; ukendte farver og sider droppes stille (formaterne validerer selv). */
export function specToDocument(
  spec: MindMapSpec,
  options: { readonly id?: string } = {},
): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const styles: Record<string, ElementStyle> = {};
  const assets: Record<string, ImageAsset> = {};
  const visit = (topic: TopicSpec, id: string, depth: number) => {
    const data: Record<string, unknown> = {};
    if (depth === 1 && topic.side) data.side = topic.side;
    if (topic.collapsed) data.collapsed = true;
    if (topic.note) data.note = topic.note;
    if (topic.icons?.length) data.icons = normalizeIcons(topic.icons);
    if (topic.markers?.length) data.markers = normalizeMarkers(topic.markers);
    if (topic.image) {
      data.image = topic.image.id;
      data.imageWidth = topic.image.width;
      assets[topic.image.id] = topic.image.asset;
    }
    nodes.push({
      id,
      type: depth === 0 ? ROOT_NODE : TOPIC_NODE,
      text: topic.text,
      data: data as DiagramNode['data'],
    });
    if (topic.color && paletteColor(topic.color)) styles[id] = { color: topic.color };
    for (const child of topic.children) {
      const childId = createId('n');
      edges.push({ id: createId('e'), type: BRANCH_EDGE, source: id, target: childId, data: {} });
      visit(child, childId, depth + 1);
    }
  };
  const rootId = createId('n');
  visit(spec.root, rootId, 0);
  const doc = createDocument({
    id: options.id ?? createId('doc'),
    diagramType: MINDMAP_TYPE_ID,
    title: spec.title || spec.root.text || t('type.fallbackTitle'),
    nodes,
    edges,
  });
  return Object.keys(assets).length > 0 ? { ...doc, styles, assets } : { ...doc, styles };
}

/** Teksten en node må have: én linje med normaliseret mellemrum. */
export const cleanText = (text: string): string => normalizeText(text);

/** Antal noder i specen (roden medregnet). */
export function countTopics(spec: TopicSpec): number {
  return 1 + spec.children.reduce((n, c) => n + countTopics(c), 0);
}

/** Specen som en tekst-træstruktur til sammenligning af eksport og import. */
export function describeSpec(spec: TopicSpec, depth = 0): string[] {
  const line = `${'  '.repeat(depth)}${spec.text}${spec.side ? ` [${spec.side}]` : ''}${spec.collapsed ? ' [folded]' : ''}${spec.color ? ` [${spec.color}]` : ''}`;
  return [line, ...spec.children.flatMap((c) => describeSpec(c, depth + 1))];
}

export type { DiagramDocument, DiagramNode };

/** Antal billeder i dokumentet (til advarsler i formater der ikke kan vise dem). */
/** Antal af et slags indhold (billeder eller noter) i træet. */
function countIn(topic: TopicSpec, has: (t: TopicSpec) => boolean): number {
  return (has(topic) ? 1 : 0) + topic.children.reduce((n, c) => n + countIn(c, has), 0);
}

/** Advarsel om billeder og noter der ikke kan eksporteres til formatet; tom liste hvis intet mistes. */
export function leftOutWarning(doc: DiagramDocument, format: string): string[] {
  const root = specOf(doc).root;
  const images = countIn(root, (t) => t.image !== null);
  const notes = countIn(root, (t) => Boolean(t.note));
  const free = freeTopicIds(doc).length;
  const parts = [
    free > 0 ? t('export.itemsFree', { count: free }) : '',
    images > 0 ? t('export.itemsImages', { count: images }) : '',
    notes > 0 ? t('export.itemsNotes', { count: notes }) : '',
  ].filter(Boolean);
  return parts.length > 0 ? [t('export.leftOut', { items: parts.join(', '), format })] : [];
}

/** Advarsel om frie emner i formater der kun har et træ (og ikke ellers advarer om det, der mistes). */
export function freeTopicsWarning(doc: DiagramDocument, format: string): string[] {
  const free = freeTopicIds(doc).length;
  return free > 0
    ? [t('export.leftOut', { items: t('export.itemsFree', { count: free }), format })]
    : [];
}
