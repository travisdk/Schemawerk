// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportResult } from '@schemawerk/core';
import { t } from '../messages';
import { paletteFromValue } from './color-match';
import { SkipCounter, withWarnings } from './skipped';
import { readZipEntries, isZip, UnsafeZipError } from './zip-safe';
import {
  attr,
  childrenNamed,
  countElements,
  parseXml,
  plainTextOf,
  type XmlNode,
} from './xml-safe';
import { rootFrom, topicOf, type RawTopic } from './topics';
import { specToDocument, type MindMapSpec } from './spec';

/**
 * XMind (kun import). Både det nye format (zip med content.json) og XMind 8 (zip med content.xml).
 * Ark vælges af brugeren; uden valg bruges det første. Noter, links, markeringer, flydende emner, opsummeringer,
 * rammer og relationer springes over med en samlet advarsel.
 */

interface Sheet {
  readonly title: string;
  readonly build: (skipped: SkipCounter) => RawTopic;
  readonly skipSheetLevel: (skipped: SkipCounter) => void;
}

type JsonTopic = Record<string, unknown>;

// Komplekst bevidst: én læsning af et emne i det nye XMind-format med alle de ting der springes over.
function zenTopic(topic: JsonTopic, depth: number, skipped: SkipCounter): RawTopic {
  if (topic.notes) skipped.add('note');
  if (topic.href) skipped.add('link');
  if (Array.isArray(topic.markers)) for (const _ of topic.markers) skipped.add('marker');
  if (Array.isArray(topic.labels)) for (const _ of topic.labels) skipped.add('other');
  if (topic.image) skipped.add('image');
  const children = (topic.children ?? {}) as Record<string, unknown>;
  for (const _ of Array.isArray(children.summary) ? children.summary : []) skipped.add('summary');
  for (const _ of Array.isArray(children.detached) ? children.detached : [])
    skipped.add('floating');
  const style = (topic.style ?? {}) as { properties?: Record<string, unknown> };
  const fill = style.properties?.['svg:fill'];
  const attached = Array.isArray(children.attached) ? (children.attached as JsonTopic[]) : [];
  return {
    text: String(topic.title ?? ''),
    collapsed: topic.branch === 'folded',
    color: depth === 1 ? paletteFromValue(typeof fill === 'string' ? fill : undefined) : null,
    children: attached.map((c) => zenTopic(c, depth + 1, skipped)),
  };
}

function zenSheets(json: unknown): Sheet[] {
  if (!Array.isArray(json))
    throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notMap') }));
  return json.map((sheet: JsonTopic, i) => ({
    title: String(sheet.title ?? '') || t('import.sheet', { n: i + 1 }),
    build: (skipped) => zenTopic((sheet.rootTopic ?? {}) as JsonTopic, 0, skipped),
    skipSheetLevel: (skipped) => {
      for (const _ of Array.isArray(sheet.relationships) ? sheet.relationships : [])
        skipped.add('relation');
      for (const _ of Array.isArray(sheet.boundaries) ? sheet.boundaries : [])
        skipped.add('boundary');
    },
  }));
}

function xmlTopic(el: XmlNode, depth: number, skipped: SkipCounter): RawTopic {
  if (childrenNamed(el, 'notes').length) skipped.add('note');
  for (const _ of childrenNamed(el, 'labels')) skipped.add('other');
  if (attr(el, 'href')) skipped.add('link');
  // Billeder i XMind 8 står som xhtml:img (med præfiks); begge former tælles.
  skipped.add(
    'image',
    countElements(el, 'xhtml:img', 'children') + countElements(el, 'img', 'children'),
  );
  for (const _ of childrenNamed(el, 'marker-refs')) skipped.add('marker');
  const children = childrenNamed(el, 'children');
  const topics = children.flatMap((c) => childrenNamed(c, 'topics'));
  const attached = topics.filter(
    (x) => attr(x, 'type') !== 'detached' && attr(x, 'type') !== 'summary',
  );
  for (const x of topics.filter((x) => attr(x, 'type') === 'detached'))
    for (const _ of childrenNamed(x, 'topic')) skipped.add('floating');
  for (const x of topics.filter((x) => attr(x, 'type') === 'summary'))
    for (const _ of childrenNamed(x, 'topic')) skipped.add('summary');
  return {
    text:
      childrenNamed(el, 'title')
        .map((x) => plainTextOf(x))
        .join(' ') || (typeof el['#text'] === 'string' ? el['#text'] : ''),
    collapsed: attr(el, 'branch') === 'folded',
    color: null,
    children: attached
      .flatMap((x) => childrenNamed(x, 'topic'))
      .map((c) => xmlTopic(c, depth + 1, skipped)),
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
      build: (skipped) => xmlTopic(root, 0, skipped),
      skipSheetLevel: (skipped) => {
        for (const rel of childrenNamed(sheet, 'relationships'))
          skipped.add('relation', childrenNamed(rel, 'relationship').length);
        for (const bnd of childrenNamed(sheet, 'boundaries'))
          skipped.add('boundary', childrenNamed(bnd, 'boundary').length);
      },
    };
  });
}

/** Ark-titler i en XMind-fil (til valg i importdialogen). Fejl for filer der ikke er XMind. */
export function xmindSheets(bytes: Uint8Array): string[] {
  return loadSheets(bytes).map((s) => s.title);
}

function loadSheets(bytes: Uint8Array): Sheet[] {
  if (!isZip(bytes))
    throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notZip') }));
  let entries: Map<string, Uint8Array>;
  try {
    entries = readZipEntries(bytes, (name) => name === 'content.json' || name === 'content.xml');
  } catch (error) {
    const message = error instanceof UnsafeZipError ? error.message : t('error.notZip');
    throw new Error(t('error.unreadable', { format: 'XMind', message }));
  }
  const json = entries.get('content.json');
  if (json) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(json));
    } catch {
      throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notMap') }));
    }
    return zenSheets(parsed);
  }
  const xml = entries.get('content.xml');
  if (xml) {
    try {
      return xmlSheets(parseXml(new TextDecoder().decode(xml)));
    } catch (error) {
      throw new Error(
        t('error.unreadable', { format: 'XMind', message: (error as Error).message }),
      );
    }
  }
  throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.noContent') }));
}

/** Importerer ét ark (indeks, standard 0) af en XMind-fil. */
export function fromXmind(
  bytes: Uint8Array,
  options: { readonly sheet?: number } = {},
): ImportResult {
  const sheets = loadSheets(bytes);
  const sheet = sheets[options.sheet ?? 0];
  if (!sheet) throw new Error(t('error.noSheet', { n: (options.sheet ?? 0) + 1 }));
  const skipped = new SkipCounter();
  sheet.skipSheetLevel(skipped);
  const top = sheet.build(skipped);
  const { root } = rootFrom([top], sheet.title || t('type.fallbackTitle'));
  const spec: MindMapSpec = {
    title: sheet.title || root.text || t('type.fallbackTitle'),
    root: topicOf(root),
  };
  return { document: specToDocument(spec), warnings: withWarnings([], skipped) };
}
