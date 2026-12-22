// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, ImportResult } from '@schemawerk/core';
import type { Side } from '../constants';
import { t } from '../messages';
import { hexFor, paletteFromValue } from './color-match';
import { SkipCounter, withWarnings } from './skipped';
import { firstContentLine } from './detect';
import { specOf, specToDocument, type MindMapSpec, type TopicSpec } from './spec';
import { rootFrom, topicOf, type RawTopic } from './topics';
import { markerForName, markerNameIn } from './icon-table';

/**
 * PlantUML `@startmindmap`. Niveauet er antallet af tegn i markøren: `*`, `**`, … (og `#`, `##` i den
 * Markdown-agtige variant). Et `+` eller `-` i markøren giver siden: `++ tekst` er en gren til højre,
 * `-- tekst` en til venstre; dybere niveauer arver siden. `[#farve]` efter markøren er en farve, og
 * `[collapsed]` til sidst er en foldet gren (Schemawerks tilføjelse). Titel-linjen bevares.
 */

interface Line {
  readonly depth: number;
  readonly marker: string;
  readonly topic: RawTopic & { children: RawTopic[] };
}

const LINE = /^(\*+|\++|-+|#+)(\[#[^\]]*\])?\s*(.*?)\s*$/;
const COLLAPSED = /\s*\[collapsed\]$/;
const ICON = /<&([\w-]+)>/g;

function sideOfMarker(marker: string): Side | null {
  if (marker[0] === '+') return 'right';
  if (marker[0] === '-') return 'left';
  return null;
}

function parseLine(raw: string): Line | null {
  const m = LINE.exec(raw.trim());
  if (!m) return null;
  const marker = m[1] ?? '*';
  const rest = m[3] ?? '';
  const collapsed = COLLAPSED.test(rest);
  const text = rest.replace(COLLAPSED, '').trim();
  return {
    depth: marker.length,
    marker,
    topic: {
      text,
      side: null,
      collapsed,
      color: paletteFromValue(m[2] ? m[2].slice(2, -1) : undefined),
      markers: [],
      children: [],
    },
  };
}

type Placed = { depth: number; topic: RawTopic & { children: RawTopic[] }; side: Side | null };

/** Lægger en linje under den nærmeste forælder med lavere niveau; hopper niveauer over, med advarsel. */
function place(parsed: Line, stack: Placed[], tops: Placed[], warnings: string[]): void {
  const sideMark = sideOfMarker(parsed.marker);
  const branch = stack.find((s) => s.depth === 2)?.side ?? null;
  const side = parsed.depth === 2 ? sideMark : parsed.depth > 2 ? branch : null;
  while (stack.length > 0 && (stack[stack.length - 1]?.depth ?? 0) >= parsed.depth) stack.pop();
  const entry: Placed = {
    depth: parsed.depth,
    topic: { ...parsed.topic, side: parsed.depth === 1 ? null : side },
    side,
  };
  const parent = stack[stack.length - 1];
  if (parent) {
    if (parsed.depth > parent.depth + 1)
      warnings.push(t('error.depthJump', { text: parsed.topic.text }));
    parent.topic.children.push(entry.topic);
  } else tops.push(entry);
  stack.push(entry);
}

/**
 * Teksten uden billeder (<img:sti>, der ikke vises) og uden OpenIconic-ikoner (<&navn>), som oversættes til
 * markører; ukendte navne springes over og tælles.
 */
function contentOf(raw: string, skipped: SkipCounter): { text: string; markers: string[] } {
  const images = raw.match(/<img:[^>]*>/g) ?? [];
  skipped.add('image', images.length);
  const withoutImages = raw.replace(/<img:[^>]*>/g, '');
  const markers: string[] = [];
  for (const [, name] of withoutImages.matchAll(ICON)) {
    const marker = name ? markerForName('plantuml', name) : null;
    if (marker) markers.push(marker);
    else skipped.add('icon');
  }
  return { text: withoutImages.replace(ICON, '').trim(), markers };
}

export function fromPlantUmlMindmap(text: string): ImportResult {
  if (firstContentLine(text) !== '@startmindmap')
    throw new Error(t('error.unreadable', { format: 'PlantUML', message: t('error.notMap') }));
  const skipped = new SkipCounter();
  const warnings: string[] = [];
  let title = '';
  const stack: Placed[] = [];
  const tops: Placed[] = [];
  let inside = false;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('@startmindmap')) {
      inside = true;
      continue;
    }
    if (line.startsWith('@endmindmap')) break;
    if (!inside || line === '' || line.startsWith("'")) continue;
    if (/^title\s/i.test(line)) {
      title = line.replace(/^title\s+/i, '').trim();
      continue;
    }
    if (/^(skinparam|<style|<\/style|!|hide|left to right)/i.test(line)) {
      skipped.add('other');
      continue;
    }
    const parsed = parseLine(line);
    if (!parsed) {
      skipped.add('other');
      continue;
    }
    const { text, markers } = contentOf(parsed.topic.text, skipped);
    place({ ...parsed, topic: { ...parsed.topic, text, markers } }, stack, tops, warnings);
  }
  if (tops.length === 0)
    throw new Error(t('error.unreadable', { format: 'PlantUML', message: t('error.noNodes') }));
  const { root } = rootFrom(
    tops.map((x) => x.topic),
    title || t('type.fallbackTitle'),
  );
  // Én øverste node (*) er roden; flere øverste noder har fået samlet rod og bruger deres egen side.
  const spec: MindMapSpec = {
    title: title || root.text || t('type.fallbackTitle'),
    root: topicOf(root),
  };
  return { document: specToDocument(spec), warnings: withWarnings(warnings, skipped) };
}

function markerFor(depth: number, side: Side | null, rootDepth: boolean): string {
  if (rootDepth || depth <= 1) return '*'.repeat(Math.max(depth, 1));
  const char = side === 'right' ? '+' : side === 'left' ? '-' : '*';
  return char.repeat(depth);
}

function writeTopic(spec: TopicSpec, depth: number, branchSide: Side | null, out: string[]): void {
  const side = depth === 1 ? spec.side : branchSide;
  const marker = depth === 0 ? '*' : markerFor(depth + 1, side, false);
  const color = spec.color ? `[${hexFor(spec.color) ?? ''}]` : '';
  const collapsed = spec.collapsed ? ' [collapsed]' : '';
  const icons = (spec.markers ?? []).flatMap((m) => {
    const name = markerNameIn('plantuml', m);
    return name ? [`<&${name}> `] : [];
  });
  out.push(`${marker}${color} ${icons.join('')}${spec.text}${collapsed}`);
  for (const child of spec.children) writeTopic(child, depth + 1, side, out);
}

/** Et mind map som PlantUML `@startmindmap`; side som + og -, foldning og farve som beskrevet ovenfor. */
export function toPlantUmlMindmap(doc: DiagramDocument): string {
  const spec = specOf(doc);
  const out = ['@startmindmap', `title ${spec.title.replace(/\n/g, ' ')}`];
  writeTopic(spec.root, 0, null, out);
  out.push('@endmindmap');
  return `${out.join('\n')}\n`;
}

export type { Side };
