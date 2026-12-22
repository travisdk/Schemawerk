// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { markerForName, markerNameIn } from './icon-table';
import type { DiagramDocument, ImportResult } from '@schemawerk/core';
import { t } from '../messages';
import { hexFor, paletteFromValue } from './color-match';
import { SkipCounter, withWarnings } from './skipped';
import { firstContentLine } from './detect';
import { specOf, specToDocument, type MindMapSpec, type TopicSpec } from './spec';
import { rootFrom, topicOf, type RawTopic } from './topics';
import type { Side } from '../constants';

/**
 * Mermaid `mindmap`. Hierarkiet følger indrykningen. Alle nodeformer læses (fx `id[tekst]`, `id(tekst)`,
 * `id((tekst))`, `id)tekst(`, `id{{tekst}}`, `id>tekst]` og ren tekst), også med anførselstegn.
 * Side, foldning og farve skrives som klasser (`:::left`, `:::right`, `:::folded`, `:::color-<id>`), så de
 * kan læses igen; Mermaid selv ignorerer ukendte klasser. `::icon(…)`-linjer springes over med en advarsel.
 */

const SHAPES: readonly RegExp[] = [
  /^[\w-]*\(\((.*)\)\)$/, // ((cirkel))
  /^[\w-]*\)\)(.*)\(\($/, // ))bang((
  /^[\w-]*\{\{(.*)\}\}$/, // {{sekskant}}
  /^[\w-]*\((.*)\)$/, // (afrundet)
  /^[\w-]*\[(.*)\]$/, // [firkant]
  /^[\w-]*\)(.*)\($/, // )sky(
  /^[\w-]*>(.*)\]$/, // >asymmetrisk]
];

/** Teksten i en node uden figur og uden anførselstegn; `#quot;` og `#35;` er Mermaids indkodninger. */
export function shapeText(raw: string): string {
  let text = raw.trim();
  for (const shape of SHAPES) {
    const m = shape.exec(text);
    if (m) {
      text = m[1] ?? '';
      break;
    }
  }
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) text = text.slice(1, -1);
  return text
    .replace(/#quot;/g, '"')
    .replace(/#35;/g, '#')
    .trim();
}

interface Node {
  readonly indent: number;
  readonly raw: RawTopic & { children: RawTopic[] };
}

function frontmatterTitle(lines: readonly string[]): string {
  if (lines[0]?.trim() !== '---') return '';
  for (let i = 1; i < lines.length && lines[i]?.trim() !== '---'; i++) {
    const m = /^title:\s*(.*)$/.exec((lines[i] ?? '').trim());
    if (m) return (m[1] ?? '').replace(/^["']|["']$/g, '').trim();
  }
  return '';
}

const KNOWN_CLASSES = new Set(['left', 'right', 'folded']);

/** Et emne under opbygning: ikoner og markører kan tilføjes af en ::icon-linje lige efter noden. */
interface MutableTopic extends RawTopic {
  icons: string[];
  markers: string[];
  children: RawTopic[];
}

/** En node-linje som emne og klasserne den har (side, folding, farve). */
function topicFromLine(content: string, skipped: SkipCounter): MutableTopic {
  const at = content.indexOf(':::');
  const shapePart = at >= 0 ? content.slice(0, at) : content;
  const classes =
    at >= 0
      ? content
          .slice(at + 3)
          .trim()
          .split(/\s+/)
          .filter(Boolean)
      : [];
  for (const c of classes)
    if (!KNOWN_CLASSES.has(c) && !c.startsWith('color-')) skipped.add('class');
  return {
    text: shapeText(shapePart),
    side: classes.includes('left') ? 'left' : classes.includes('right') ? 'right' : null,
    collapsed: classes.includes('folded'),
    color: paletteFromValue(classes.find((c) => c.startsWith('color-'))?.slice(6)),
    icons: [],
    markers: [],
    children: [],
  };
}

/** ::icon(fa fa-navn) hører til noden lige før. Navne der ikke findes i oversættelsestabellen springes over. */
function attachIcon(content: string, topic: RawTopic | undefined, skipped: SkipCounter): void {
  const name = /^::icon\(\s*fa\s+(fa-[\w-]+)\s*\)/.exec(content)?.[1];
  const marker = name ? markerForName('mermaid', name) : null;
  if (!topic || !marker) {
    skipped.add('icon');
    return;
  }
  (topic as MutableTopic).markers.push(marker);
}

/** Lægger hver node under den nærmeste forælder med mindre indrykning (indrykningen er hierarkiet). */
function buildTree(body: readonly string[], skipped: SkipCounter): RawTopic[] {
  const stack: Node[] = [];
  const tops: MutableTopic[] = [];
  for (const rawLine of body) {
    if (rawLine.trim() === '' || rawLine.trim().startsWith('%%')) continue;
    const content = rawLine.trim();
    if (content.startsWith('::icon')) {
      attachIcon(content, stack[stack.length - 1]?.raw, skipped);
      continue;
    }
    // Andre ::-direktiver (fx ::style) er ikke noder; de springes over i stedet for at blive til tekst.
    if (content.startsWith('::')) {
      skipped.add('other');
      continue;
    }
    const indent = rawLine.length - rawLine.trimStart().length;
    const topic = topicFromLine(content, skipped);
    while (stack.length > 0 && (stack[stack.length - 1]?.indent ?? 0) >= indent) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent) parent.raw.children.push(topic);
    else tops.push(topic);
    stack.push({ indent, raw: topic });
  }
  return tops;
}

export function fromMermaidMindmap(text: string): ImportResult {
  if (firstContentLine(text) !== 'mindmap')
    throw new Error(t('error.unreadable', { format: 'Mermaid', message: t('error.notMap') }));
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const title = frontmatterTitle(lines);
  const skipped = new SkipCounter();
  const body = lines.slice(lines.indexOf('mindmap') >= 0 ? lines.indexOf('mindmap') + 1 : 0);
  const tops = buildTree(body, skipped);
  if (tops.length === 0)
    throw new Error(t('error.unreadable', { format: 'Mermaid', message: t('error.noNodes') }));
  const warnings = tops.length > 1 ? [t('error.extraRoots', { count: tops.length - 1 })] : [];
  const { root } = rootFrom(tops, title || t('type.fallbackTitle'));
  const spec: MindMapSpec = {
    title: title || root.text || t('type.fallbackTitle'),
    root: topicOf(root),
  };
  return { document: specToDocument(spec), warnings: withWarnings(warnings, skipped) };
}

const encode = (text: string) => text.replace(/#/g, '#35;').replace(/"/g, '#quot;');
const SIDE_CLASS: Record<Side, string> = { left: 'left', right: 'right' };

function writeTopic(
  spec: TopicSpec,
  depth: number,
  indent: string,
  out: string[],
  index: { n: number },
): void {
  const id = `n${index.n++}`;
  const classes: string[] = [];
  if (depth === 1 && spec.side) classes.push(SIDE_CLASS[spec.side]);
  if (spec.collapsed) classes.push('folded');
  if (spec.color) classes.push(`color-${spec.color}`);
  const suffix = classes.length > 0 ? `:::${classes.join(' ')}` : '';
  const text = `"${encode(spec.text)}"`;
  out.push(
    depth === 0
      ? `${indent}${id}(("${encode(spec.text)}"))${suffix}`
      : `${indent}${id}[${text}]${suffix}`,
  );
  // Mermaid tillader ét ikon pr. node; det første der har et Font Awesome-navn bruges.
  const icon = (spec.markers ?? []).map((m) => markerNameIn('mermaid', m)).find(Boolean);
  if (icon) out.push(`${indent}  ::icon(fa ${icon})`);
  for (const child of spec.children) writeTopic(child, depth + 1, `${indent}  `, out, index);
}

/** Et mind map som Mermaid `mindmap` (med frontmatter-titel). */
export function toMermaidMindmap(doc: DiagramDocument): string {
  const spec = specOf(doc);
  const out = ['---', `title: ${spec.title.replace(/\n/g, ' ')}`, '---', 'mindmap'];
  writeTopic(spec.root, 0, '  ', out, { n: 0 });
  return `${out.join('\n')}\n`;
}

export { hexFor };
