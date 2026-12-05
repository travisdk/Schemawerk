// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from '../messages';
import { paletteFromValue } from './color-match';
import type { SkipCounter } from './skipped';
import { pickImage, type ImportCtx } from './images-import';
import type { RawTopic } from './topics';
import { markersFrom, type Sheet } from './xmind-shared';

/** Det nye XMind-format: arkene og emnerne i `content.json`. */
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

export function zenSheets(json: unknown): Sheet[] {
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
