// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ImportResult } from '@schemawerk/core';
import { type Side } from '../constants';
import { hexFor, paletteFromValue } from './color-match';
import {
  attr,
  childrenNamed,
  countElements,
  escapeXml,
  parseXml,
  plainTextOf,
  type XmlNode,
} from './xml-safe';
import { SkipCounter, withWarnings, type SkipKind } from './skipped';
import { rootFrom, topicOf, type RawTopic } from './topics';
import { specOf, specToDocument, type MindMapSpec, type TopicSpec } from './spec';
import { t } from '../messages';

/**
 * FreeMind (.mm) og Freeplane. Læses: tekst (TEXT eller HTML-indholdet), folding, side (POSITION på
 * hovedgrene) og farve (node- eller kantfarve). Notes, links, ikoner m.m. springes over med en samlet advarsel.
 */

const SKIP_CHILD: Record<string, SkipKind> = {
  icon: 'icon',
  arrowlink: 'link',
  linktarget: 'link',
  cloud: 'cloud',
  attribute: 'attribute',
  attribute_layout: 'attribute',
  visible_attribute: 'attribute',
};

const NODE = 'node';

/** Læser et <node>-element (rekursivt) og tæller det der springes over. */
function readNode(el: XmlNode, skipped: SkipCounter, depth: number): RawTopic {
  const richcontents = childrenNamed(el, 'richcontent');
  const noteRich = richcontents.filter(
    (r) => attr(r, 'TYPE') === 'NOTE' || attr(r, 'TYPE') === 'DETAILS',
  );
  for (const _ of noteRich) skipped.add('note');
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
  // Billeder: et ExternalObject-hook på noden, og <img> i HTML-indholdet (richcontent). Andre hooks er formler m.m.
  for (const hook of childrenNamed(el, 'hook'))
    skipped.add(attr(hook, 'NAME') === 'ExternalObject' ? 'image' : 'hook');
  for (const rich of richcontents) skipped.add('image', countElements(rich, 'img'));
  const side = depth === 1 ? sideOf(attr(el, 'POSITION')) : null;
  const children = childrenNamed(el, NODE)
    .filter((c) => !isSummary(c, skipped))
    .map((c) => readNode(c, skipped, depth + 1));
  return {
    text,
    side,
    collapsed: attr(el, 'FOLDED') === 'true',
    color,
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
export function fromFreeMind(text: string): ImportResult {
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
  const root = readNode(first as XmlNode, skipped, 0);
  const rawRoot = rootFrom([root], root.text || t('type.fallbackTitle')).root;
  const spec: MindMapSpec = { title: root.text || t('type.fallbackTitle'), root: topicOf(rawRoot) };
  return { document: specToDocument(spec), warnings: withWarnings(warnings, skipped) };
}

// ---- eksport ----

const COLOR_ATTR = (spec: TopicSpec) => (spec.color ? hexFor(spec.color) : null);

function writeNode(spec: TopicSpec, depth: number, indent: string, out: string[]): void {
  const attrs = [`TEXT="${escapeXml(spec.text)}"`];
  if (depth === 1 && spec.side) attrs.push(`POSITION="${spec.side}"`);
  if (spec.collapsed) attrs.push('FOLDED="true"');
  const color = COLOR_ATTR(spec);
  if (spec.children.length === 0 && !color) {
    out.push(`${indent}<node ${attrs.join(' ')}/>`);
    return;
  }
  out.push(`${indent}<node ${attrs.join(' ')}>`);
  if (color) out.push(`${indent}  <edge COLOR="${color}"/>`);
  for (const child of spec.children) writeNode(child, depth + 1, `${indent}  `, out);
  out.push(`${indent}</node>`);
}

/** Et mind map som FreeMind/Freeplane-fil (.mm). Side, foldning og farve skrives så de kan læses igen. */
export function toFreeMind(doc: DiagramDocument): string {
  const spec = specOf(doc);
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<map version="freeplane 1.12.1">'];
  writeNode(spec.root, 0, '  ', out);
  out.push('</map>');
  return `${out.join('\n')}\n`;
}

export type { Side };
