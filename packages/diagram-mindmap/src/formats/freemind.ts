// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ImportResult } from '@schemawerk/core';
import { type Side } from '../constants';
import { hexFor, paletteFromValue } from './color-match';
import {
  attr,
  childrenNamed,
  escapeXml,
  findNamed,
  htmlParagraphs,
  parseXml,
  plainTextOf,
  type XmlNode,
} from './xml-safe';
import { normalizePath, pickImage, type ImageRef, type ImportCtx } from './images-import';
import { base64ToBytes, type ImageAsset } from '@schemawerk/core';
import { SkipCounter, withWarnings, type SkipKind } from './skipped';
import { markerForName, markerNameIn } from './icon-table';
import { rootFrom, topicOf, type RawTopic } from './topics';
import { specOf, specToDocument, type MindMapSpec, type TopicSpec } from './spec';
import { t } from '../messages';
import type { TextImportOptions } from '@schemawerk/core';

/** Elementer der ikke vises, og hvad de tælles som (ét sted, så tællingen er ens for alle noder). */
const SKIP_CHILD: Record<string, SkipKind> = {
  arrowlink: 'link',
  linktarget: 'link',
  cloud: 'cloud',
  attribute: 'attribute',
  attribute_layout: 'attribute',
  visible_attribute: 'attribute',
};

const NODE = 'node';

/** Billedreferencer på en node: ExternalObject-hooks og <img> i nodens eget indhold (richcontent NODE). */
function imageRefsOf(el: XmlNode, nodeRich: XmlNode | undefined): ImageRef[] {
  const hooks = childrenNamed(el, 'hook')
    .filter((h) => attr(h, 'NAME') === 'ExternalObject')
    .map((h) => ({ src: attr(h, 'URI') ?? '', fraction: Number(attr(h, 'SIZE')) || undefined }));
  const inline = nodeRich
    ? findNamed(nodeRich, 'img').map((img) => ({ src: attr(img, 'src') ?? '' }))
    : [];
  return [...hooks, ...inline].filter((r) => r.src !== '');
}

/** Freeplane-ikoner (<icon BUILTIN>) oversættes til markører; ukendte navne springes over og tælles. */
function markersOf(el: XmlNode, skipped: SkipCounter): string[] {
  const markers: string[] = [];
  for (const icon of childrenNamed(el, 'icon')) {
    const marker = markerForName('freemind', attr(icon, 'BUILTIN') ?? '');
    if (marker) markers.push(marker);
    else skipped.add('icon');
  }
  return markers;
}

/** Læser et <node>-element (rekursivt) og tæller det der springes over. */
function readNode(el: XmlNode, ctx: ImportCtx, depth: number): RawTopic {
  const { skipped } = ctx;
  const richcontents = childrenNamed(el, 'richcontent');
  // Noten (TYPE NOTE) læses som tekst; detaljer (DETAILS) springes over.
  const noteRich = richcontents.find((r) => attr(r, 'TYPE') === 'NOTE');
  const note = noteRich ? htmlParagraphs(noteRich) : null;
  for (const rich of richcontents.filter((r) => attr(r, 'TYPE') === 'DETAILS')) {
    skipped.add('note');
    for (const _ of findNamed(rich, 'img')) skipped.add('image');
  }
  for (const _ of findNamed(noteRich ?? {}, 'img')) skipped.add('image');
  const nodeRich = richcontents.find(
    (r) => attr(r, 'TYPE') === 'NODE' || attr(r, 'TYPE') === undefined,
  );
  const text = attr(el, 'TEXT') ?? (nodeRich ? plainTextOf(nodeRich) : '');
  const edge = childrenNamed(el, 'edge')[0];
  const color = paletteFromValue(attr(el, 'COLOR') ?? attr(edge, 'COLOR'));
  for (const [key, kind] of Object.entries(SKIP_CHILD)) {
    for (const _ of childrenNamed(el, key)) skipped.add(kind);
  }
  // Et node-attribut LINK er et hyperlink på noden.
  if (attr(el, 'LINK')) skipped.add('link');
  // Andre hooks (fx formler) springes over; ExternalObject-hooks er billeder og behandles nedenfor.
  for (const hook of childrenNamed(el, 'hook'))
    if (attr(hook, 'NAME') !== 'ExternalObject') skipped.add('hook');
  const image = pickImage(imageRefsOf(el, nodeRich), ctx);
  const markers = markersOf(el, skipped);
  const side = depth === 1 ? sideOf(attr(el, 'POSITION')) : null;
  const children = childrenNamed(el, NODE)
    .filter((c) => !isSummary(c, skipped))
    .map((c) => readNode(c, ctx, depth + 1));
  return {
    text,
    side,
    collapsed: attr(el, 'FOLDED') === 'true',
    color,
    image,
    note: note && note !== '' ? note : null,
    markers,
    children,
  };
}

/** En opsummering (klamme) i Freeplane er en node med hook SummaryNode: den springes over, og det tælles. */
function isSummary(el: XmlNode, skipped: SkipCounter): boolean {
  const hooks = childrenNamed(el, 'hook');
  if (!hooks.some((h) => attr(h, 'NAME') === 'SummaryNode')) return false;
  skipped.add('summary');
  return true;
}

function sideOf(value: string | undefined): Side | null {
  return value === 'left' || value === 'right' ? value : null;
}

/** Læser en FreeMind/Freeplane-fil. Fejl kun hvis det ikke er et mind map overhovedet. */
export function fromFreeMind(text: string, options: TextImportOptions = {}): ImportResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = parseXml(text);
  } catch (error) {
    throw new Error(
      t('error.unreadable', { format: 'FreeMind', message: (error as Error).message }),
    );
  }
  const map = parsed.map as XmlNode | undefined;
  if (!map)
    throw new Error(t('error.unreadable', { format: 'FreeMind', message: t('error.notMap') }));
  const skipped = new SkipCounter();
  const tops = childrenNamed(map, NODE);
  if (tops.length === 0)
    throw new Error(t('error.unreadable', { format: 'FreeMind', message: t('error.noNodes') }));
  const warnings: string[] = [];
  if (tops.length > 1) {
    warnings.push(t('error.extraRoots', { count: tops.length - 1 }));
    for (const _ of tops.slice(1)) skipped.add('other');
  }
  const first = tops[0];
  const problems: string[] = [];
  const root = readNode(first as XmlNode, { skipped, resources: options.resources, problems }, 0);
  const rawRoot = rootFrom([root], root.text || t('type.fallbackTitle')).root;
  const spec: MindMapSpec = { title: root.text || t('type.fallbackTitle'), root: topicOf(rawRoot) };
  return {
    document: specToDocument(spec),
    warnings: withWarnings([...warnings, ...problems], skipped),
  };
}

// ---- eksport ----

const COLOR_ATTR = (spec: TopicSpec) => (spec.color ? hexFor(spec.color) : null);

/** Filnavnet et billede får i Images-mappen: hashen og filtypen. */
export function imageFileName(asset: ImageAsset): string {
  const ext = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
  }[asset.mime];
  return `${asset.hash.slice(0, 24)}.${ext}`;
}

function writeNode(spec: TopicSpec, depth: number, indent: string, out: string[]): void {
  const attrs = [`TEXT="${escapeXml(spec.text)}"`];
  if (depth === 1 && spec.side) attrs.push(`POSITION="${spec.side}"`);
  if (spec.collapsed) attrs.push('FOLDED="true"');
  const color = COLOR_ATTR(spec);
  // Noten skrives som richcontent TYPE="NOTE" med ett afsnit pr. linje, så den læses igen ens.
  const note = spec.note
    ? [
        `${indent}  <richcontent TYPE="NOTE"><html><head></head><body>`,
        ...spec.note.split('\n').map((line) => `${indent}    <p>${escapeXml(line)}</p>`),
        `${indent}  </body></html></richcontent>`,
      ]
    : [];
  // Billedet skrives som ExternalObject-hook, med SIZE som brøkdel af billedets naturlige bredde.
  const hook = spec.image
    ? `${indent}  <hook URI="Images/${imageFileName(spec.image.asset)}" SIZE="${Number((spec.image.width / spec.image.asset.width).toFixed(6))}" NAME="ExternalObject"/>`
    : null;
  // Markører skrives som Freeplane-ikoner med de navne formatet kender (andre udelades, se advarslen).
  const icons = (spec.markers ?? []).flatMap((m) => {
    const name = markerNameIn('freemind', m);
    return name ? [`${indent}  <icon BUILTIN="${escapeXml(name)}"/>`] : [];
  });
  if (spec.children.length === 0 && !color && !hook && note.length === 0 && icons.length === 0) {
    out.push(`${indent}<node ${attrs.join(' ')}/>`);
    return;
  }
  out.push(`${indent}<node ${attrs.join(' ')}>`);
  out.push(...note, ...icons);
  if (color) out.push(`${indent}  <edge COLOR="${color}"/>`);
  if (hook) out.push(hook);
  for (const child of spec.children) writeNode(child, depth + 1, `${indent}  `, out);
  out.push(`${indent}</node>`);
}

/** Et mind map som FreeMind/Freeplane-fil (.mm) og billederne til Images-mappen. */
export function toFreeMindBundle(doc: DiagramDocument): {
  readonly text: string;
  readonly files: readonly { readonly path: string; readonly bytes: Uint8Array }[];
} {
  const spec = specOf(doc);
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<map version="freeplane 1.12.1">'];
  writeNode(spec.root, 0, '  ', out);
  out.push('</map>');
  const images = new Map<string, ImageAsset>();
  const collect = (topic: TopicSpec) => {
    if (topic.image) images.set(topic.image.id, topic.image.asset);
    topic.children.forEach(collect);
  };
  collect(spec.root);
  const files = [...images.values()].map((asset) => ({
    path: `Images/${imageFileName(asset)}`,
    bytes: base64ToBytes(asset.data) ?? new Uint8Array(),
  }));
  return { text: `${out.join('\n')}\n`, files };
}

/** Et mind map som FreeMind/Freeplane-fil (.mm). Billederne ligger i bundlen (se toFreeMindBundle). */
export function toFreeMind(doc: DiagramDocument): string {
  return toFreeMindBundle(doc).text;
}

/** Relative filer en FreeMind-fil peger på (ExternalObject og <img> i noder); http og data: hentes ikke fra disk. */
export function freeMindReferences(text: string): string[] {
  let parsed: Record<string, unknown>;
  try {
    parsed = parseXml(text);
  } catch {
    return [];
  }
  const refs = new Set<string>();
  const srcs = [
    ...findNamed(parsed, 'hook')
      .filter((h) => attr(h, 'NAME') === 'ExternalObject')
      .map((h) => attr(h, 'URI') ?? ''),
    ...findNamed(parsed, 'img').map((img) => attr(img, 'src') ?? ''),
  ];
  for (const src of srcs) {
    if (src && !/^(https?:|data:)/i.test(src.trim())) refs.add(normalizePath(src));
  }
  return [...refs];
}

export type { Side };
