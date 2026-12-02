// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ImportResult } from '@schemawerk/core';
import { t } from '../messages';
import { paletteFromValue } from './color-match';
import { attr, childrenNamed, escapeXml, parseXml, type XmlNode } from './xml-safe';
import { SkipCounter, withWarnings } from './skipped';
import { rootFrom, topicOf, type RawTopic } from './topics';
import { specOf, specToDocument, type MindMapSpec, type TopicSpec } from './spec';
import { splitLeadingEmojis, withEmojis } from './emoji-decor';
import { markerNameIn } from './icon-table';

/**
 * OPML 2.0 (outlines). Tekst, struktur og indhold læses fra `text`. Side, foldning og farve er ikke en del
 * af OPML; de skrives som egne attributter `_side`, `_collapsed` og `_color` (andre programmer ignorerer dem).
 */

const OUTLINE = 'outline';

function readOutline(el: XmlNode, skipped: SkipCounter, depth: number): RawTopic {
  if (attr(el, '_note')) skipped.add('note');
  if (attr(el, 'url') || attr(el, 'htmlUrl')) skipped.add('link');
  if (attr(el, 'description')) skipped.add('note');
  const side = depth === 1 ? attr(el, '_side') : undefined;
  const color = paletteFromValue(attr(el, '_color'));
  const split = splitLeadingEmojis(attr(el, 'text') ?? attr(el, 'title') ?? '');
  return {
    text: split.text,
    icons: split.icons,
    markers: split.markers,
    side: side === 'left' || side === 'right' ? side : null,
    collapsed: attr(el, '_collapsed') === 'true',
    color,
    children: childrenNamed(el, OUTLINE).map((c) => readOutline(c, skipped, depth + 1)),
  };
}

export function fromOpml(text: string): ImportResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = parseXml(text);
  } catch (error) {
    throw new Error(t('error.unreadable', { format: 'OPML', message: (error as Error).message }));
  }
  const opml = parsed.opml as XmlNode | undefined;
  const body = opml?.body as XmlNode | undefined;
  if (!opml || !body)
    throw new Error(t('error.unreadable', { format: 'OPML', message: t('error.notMap') }));
  const head = opml.head as XmlNode | undefined;
  const title = head ? String(head.title ?? '').trim() : '';
  const skipped = new SkipCounter();
  const tops = childrenNamed(body, OUTLINE).map((o) => readOutline(o, skipped, 0));
  if (tops.length === 0)
    throw new Error(t('error.unreadable', { format: 'OPML', message: t('error.noNodes') }));
  const fallback = title || t('type.fallbackTitle');
  const { root } = rootFrom(tops, fallback);
  // Hovedgrenene får side fra _side; en samlet rod har ingen side.
  const spec: MindMapSpec = {
    title: title || root.text || t('type.fallbackTitle'),
    root: topicOf(root),
  };
  return { document: specToDocument(spec), warnings: withWarnings([], skipped) };
}

/** Emojierne for et emne i specen: ikoner først, derefter markørerne. */
function specEmojis(spec: TopicSpec): string[] {
  const icons = (spec.icons ?? []).flatMap((ref) =>
    ref.startsWith('emoji:') ? [ref.slice(6)] : [],
  );
  const markers = (spec.markers ?? []).flatMap((id) => {
    const emoji = markerNameIn('markdown', id);
    return emoji ? [emoji] : [];
  });
  return [...icons, ...markers];
}

function writeOutline(spec: TopicSpec, depth: number, indent: string, out: string[]): void {
  const attrs = [`text="${escapeXml(withEmojis(spec.text, specEmojis(spec)))}"`];
  if (depth === 1 && spec.side) attrs.push(`_side="${spec.side}"`);
  if (spec.collapsed) attrs.push('_collapsed="true"');
  if (spec.color) attrs.push(`_color="${spec.color}"`);
  if (spec.children.length === 0) {
    out.push(`${indent}<outline ${attrs.join(' ')}/>`);
    return;
  }
  out.push(`${indent}<outline ${attrs.join(' ')}>`);
  for (const child of spec.children) writeOutline(child, depth + 1, `${indent}  `, out);
  out.push(`${indent}</outline>`);
}

/** Et mind map som OPML 2.0 med ét øverste outline (roden). */
export function toOpml(doc: DiagramDocument): string {
  const spec = specOf(doc);
  const out = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    `  <head><title>${escapeXml(spec.title)}</title></head>`,
    '  <body>',
  ];
  writeOutline(spec.root, 0, '    ', out);
  out.push('  </body>', '</opml>');
  return `${out.join('\n')}\n`;
}
