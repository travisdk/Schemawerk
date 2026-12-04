// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportResult, ImportResources } from '@schemawerk/core';
import { t } from '../messages';
import { paletteFromValue } from './color-match';
import { SkipCounter, withWarnings } from './skipped';
import { readZipEntries, isZip, UnsafeZipError } from './zip-safe';
import {
  attr,
  childrenNamed,
  findNamed,
  htmlParagraphs,
  parseXml,
  plainTextOf,
  textOf,
  type XmlNode,
} from './xml-safe';
import { rootFrom, topicOf, type RawTopic } from './topics';
import { specToDocument, type MindMapSpec } from './spec';
import { pickImage, type ImportCtx, type ImageRef } from './images-import';
import { markerForName } from './icon-table';

/** XMind-markører (markerId) oversættes til Schemawerks markører; ukendte springes over og tælles. */
function markersFrom(ids: readonly string[], skipped: SkipCounter): string[] {
  const markers: string[] = [];
  for (const id of ids) {
    const marker = markerForName('xmind', id);
    if (marker) markers.push(marker);
    else skipped.add('marker');
  }
  return markers;
}

/**
 * XMind (kun import). Både det nye format (zip med content.json) og XMind 8 (zip med content.xml).
 * Billeder hentes fra zip-filens resources-mappe. Ark vælges af brugeren; uden valg bruges det første.
 * Noter læses som tekst (ren tekst, og i XMind 8 også HTML). Links, markører der ikke findes i tabellen,
 * flydende emner, opsummeringer, rammer og relationer springes over med en samlet advarsel.
 */

interface Sheet {
  readonly title: string;
  readonly build: (ctx: ImportCtx) => RawTopic;
  readonly skipSheetLevel: (skipped: SkipCounter) => void;
}

type JsonTopic = Record<string, unknown>;

/** Noten i det nye format: ren tekst. Kun HTML (uden ren tekst) springes over og tælles. */
function zenNote(topic: JsonTopic, skipped: SkipCounter): string | null {
  const notes = topic.notes as { plain?: { content?: unknown }; html?: unknown } | undefined;
  const plain = notes?.plain?.content;
  if (typeof plain === 'string' && plain.trim() !== '') return plain;
  if (notes?.html) skipped.add('note');
  return null;
}

/** Flydende emner hænges under rodnoden, fordi et mind map ikke kan have løsrevne emner; dybere ned springes de over. */
function zenFloating(children: Record<string, unknown>, depth: number, ctx: ImportCtx): RawTopic[] {
  const detached = (Array.isArray(children.detached) ? children.detached : []) as JsonTopic[];
  if (detached.length === 0) return [];
  if (depth > 0) {
    for (const _ of detached) ctx.skipped.add('floating');
    return [];
  }
  ctx.problems.push(t('import.floatingAttached', { count: detached.length }));
  return detached.map((d) => zenTopic(d, 1, ctx));
}

// Komplekst bevidst: én læsning af et emne i det nye XMind-format med alle de ting der springes over.
function zenTopic(topic: JsonTopic, depth: number, ctx: ImportCtx): RawTopic {
  const { skipped } = ctx;
  const note = zenNote(topic, skipped);
  const markers = markersFrom(markerIdsOf(topic), skipped);
  const children = (topic.children ?? {}) as Record<string, unknown>;
  skipUnsupported(topic, children, skipped);
  const image = imageOf(topic, ctx);
  const attached = Array.isArray(children.attached) ? (children.attached as JsonTopic[]) : [];
  return {
    text: String(topic.title ?? ''),
    collapsed: topic.branch === 'folded',
    color: depth === 1 ? paletteFromValue(fillOf(topic)) : null,
    image,
    note,
    markers,
    children: [
      ...attached.map((c) => zenTopic(c, depth + 1, ctx)),
      ...zenFloating(children, depth, ctx),
    ],
  };
}

function markerIdsOf(topic: JsonTopic): string[] {
  return Array.isArray(topic.markers)
    ? topic.markers.map((m) => String((m as JsonTopic).markerId ?? ''))
    : [];
}

/** Link, etiketter og resumé understøttes ikke; hvert springes over og tælles. */
function skipUnsupported(
  topic: JsonTopic,
  children: Record<string, unknown>,
  skipped: SkipCounter,
): void {
  if (topic.href) skipped.add('link');
  for (const _ of Array.isArray(topic.labels) ? topic.labels : []) skipped.add('other');
  for (const _ of Array.isArray(children.summary) ? children.summary : []) skipped.add('summary');
}

function imageOf(topic: JsonTopic, ctx: ImportCtx): ReturnType<typeof pickImage> {
  const src = (topic.image as JsonTopic | undefined)?.src;
  return typeof src === 'string' && src !== '' ? pickImage([{ src }], ctx) : null;
}

function fillOf(topic: JsonTopic): string | undefined {
  const style = (topic.style ?? {}) as { properties?: Record<string, unknown> };
  const fill = style.properties?.['svg:fill'];
  return typeof fill === 'string' ? fill : undefined;
}

function zenSheets(json: unknown): Sheet[] {
  if (!Array.isArray(json))
    throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notMap') }));
  return json.map((sheet: JsonTopic, i) => ({
    title: String(sheet.title ?? '') || t('import.sheet', { n: i + 1 }),
    build: (ctx) => zenTopic((sheet.rootTopic ?? {}) as JsonTopic, 0, ctx),
    skipSheetLevel: (skipped) => {
      for (const _ of Array.isArray(sheet.relationships) ? sheet.relationships : [])
        skipped.add('relation');
      for (const _ of Array.isArray(sheet.boundaries) ? sheet.boundaries : [])
        skipped.add('boundary');
    },
  }));
}

/** Billedreferencer i et XMind 8-emne: xhtml:img (med præfiks) eller img, uden for børnene. */
function xmlImageRefs(el: XmlNode): ImageRef[] {
  const own = { ...el, children: undefined };
  return [...findNamed(own, 'xhtml:img'), ...findNamed(own, 'img')]
    .map((img) => ({ src: attr(img, 'src') ?? '' }))
    .filter((r) => r.src !== '');
}

/** Noten i XMind 8: `<plain>` (ren tekst) foretrækkes; `<html>` bruges når der ikke er ren tekst. */
function xmlNote(el: XmlNode, skipped: SkipCounter): string | null {
  const [notes] = childrenNamed(el, 'notes');
  const [plain] = childrenNamed(notes, 'plain');
  const text = textOf(plain);
  if (text.trim() !== '') return text;
  const [html] = childrenNamed(notes, 'html');
  const htmlText = html ? htmlParagraphs(html) : '';
  if (htmlText.trim() !== '') return htmlText;
  if (html) skipped.add('note');
  return null;
}

/** Flydende emner i XMind 8 hænges under rodnoden (se zenFloating); dybere ned springes de over. */
function xmlFloating(topics: XmlNode[], depth: number, ctx: ImportCtx): RawTopic[] {
  const floating = topics
    .filter((x) => attr(x, 'type') === 'detached')
    .flatMap((x) => childrenNamed(x, 'topic'));
  if (floating.length === 0) return [];
  if (depth > 0) {
    for (const _ of floating) ctx.skipped.add('floating');
    return [];
  }
  ctx.problems.push(t('import.floatingAttached', { count: floating.length }));
  return floating.map((c) => xmlTopic(c, 1, ctx));
}

function xmlTopic(el: XmlNode, depth: number, ctx: ImportCtx): RawTopic {
  const { skipped } = ctx;
  const note = xmlNote(el, skipped);
  for (const _ of childrenNamed(el, 'labels')) skipped.add('other');
  if (attr(el, 'href')) skipped.add('link');
  const image = pickImage(xmlImageRefs(el), ctx);
  const markerIds = childrenNamed(el, 'marker-refs')
    .flatMap((refs) => childrenNamed(refs, 'marker-ref'))
    .map((ref) => attr(ref, 'marker-id') ?? '');
  const markers = markersFrom(markerIds, skipped);
  const children = childrenNamed(el, 'children');
  const topics = children.flatMap((c) => childrenNamed(c, 'topics'));
  const attached = topics.filter(
    (x) => attr(x, 'type') !== 'detached' && attr(x, 'type') !== 'summary',
  );
  for (const x of topics.filter((x) => attr(x, 'type') === 'summary'))
    for (const _ of childrenNamed(x, 'topic')) skipped.add('summary');
  return {
    text:
      childrenNamed(el, 'title')
        .map((x) => plainTextOf(x))
        .join(' ') || (typeof el['#text'] === 'string' ? el['#text'] : ''),
    collapsed: attr(el, 'branch') === 'folded',
    color: null,
    image,
    note,
    markers,
    children: [
      ...attached.flatMap((x) => childrenNamed(x, 'topic')).map((c) => xmlTopic(c, depth + 1, ctx)),
      ...xmlFloating(topics, depth, ctx),
    ],
  };
}

function xmlSheets(xml: Record<string, unknown>): Sheet[] {
  const content = xml['xmap-content'] as XmlNode | undefined;
  const sheets = childrenNamed(content, 'sheet');
  if (sheets.length === 0)
    throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notMap') }));
  return sheets.map((sheet, i) => {
    const titleEl = childrenNamed(sheet, 'title')[0];
    const root = childrenNamed(sheet, 'topic')[0] ?? {};
    return {
      title: (titleEl ? plainTextOf(titleEl) : '') || t('import.sheet', { n: i + 1 }),
      build: (ctx) => xmlTopic(root, 0, ctx),
      skipSheetLevel: (skipped) => {
        for (const rel of childrenNamed(sheet, 'relationships'))
          skipped.add('relation', childrenNamed(rel, 'relationship').length);
        for (const bnd of childrenNamed(sheet, 'boundaries'))
          skipped.add('boundary', childrenNamed(bnd, 'boundary').length);
      },
    };
  });
}

interface Loaded {
  readonly sheets: Sheet[];
  readonly resources: ImportResources;
}

/** Ressourcerne i zip-filen: `xap:resources/x.png` findes som `resources/x.png`. */
function resourcesOf(entries: Map<string, Uint8Array>): ImportResources {
  return { resolve: (path) => entries.get(path) ?? null };
}

function loadSheets(bytes: Uint8Array): Loaded {
  if (!isZip(bytes))
    throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notZip') }));
  let entries: Map<string, Uint8Array>;
  try {
    entries = readZipEntries(
      bytes,
      (name) => name === 'content.json' || name === 'content.xml' || name.startsWith('resources/'),
    );
  } catch (error) {
    const message = error instanceof UnsafeZipError ? error.message : t('error.notZip');
    throw new Error(t('error.unreadable', { format: 'XMind', message }));
  }
  const resources = resourcesOf(entries);
  const json = entries.get('content.json');
  if (json) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(json));
    } catch {
      throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notMap') }));
    }
    return { sheets: zenSheets(parsed), resources };
  }
  const xml = entries.get('content.xml');
  if (xml) {
    try {
      return { sheets: xmlSheets(parseXml(new TextDecoder().decode(xml))), resources };
    } catch (error) {
      throw new Error(
        t('error.unreadable', { format: 'XMind', message: (error as Error).message }),
      );
    }
  }
  throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.noContent') }));
}

/** Ark-titler i en XMind-fil (til valg i importdialogen). Fejl for filer der ikke er XMind. */
export function xmindSheets(bytes: Uint8Array): string[] {
  return loadSheets(bytes).sheets.map((s) => s.title);
}

/** Importerer ét ark (indeks, standard 0) af en XMind-fil. */
export function fromXmind(
  bytes: Uint8Array,
  options: { readonly sheet?: number } = {},
): ImportResult {
  const { sheets, resources } = loadSheets(bytes);
  const sheet = sheets[options.sheet ?? 0];
  if (!sheet) throw new Error(t('error.noSheet', { n: (options.sheet ?? 0) + 1 }));
  const skipped = new SkipCounter();
  const problems: string[] = [];
  sheet.skipSheetLevel(skipped);
  const top = sheet.build({ skipped, resources, problems });
  const { root } = rootFrom([top], sheet.title || t('type.fallbackTitle'));
  const spec: MindMapSpec = {
    title: sheet.title || root.text || t('type.fallbackTitle'),
    root: topicOf(root),
  };
  return { document: specToDocument(spec), warnings: withWarnings(problems, skipped) };
}
