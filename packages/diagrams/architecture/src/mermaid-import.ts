// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type ImportResult,
} from '@schemawerk/core';
import { moveNodes } from '@schemawerk/diagram-common';
import { arrangeArchitecture } from './arrange';
import {
  ARCHITECTURE_TYPE_ID,
  ARROW,
  BOTH,
  COMPONENT_NODE,
  JUNCTION_NODE,
  LINE,
  ZONE_NODE,
} from './constants';
import { MERMAID_ICONS } from './mermaid-icons';
import { t } from './messages';

const TITLE = String.raw`\[\s*"?([^\]"]*)"?\s*\]`;
const GROUP = new RegExp(
  `^group\\s+(\\w+)(?:\\(([\\w:-]+)\\))?\\s*(?:${TITLE})?(?:\\s+in\\s+(\\w+))?$`,
);
const SERVICE = new RegExp(
  `^service\\s+(\\w+)(?:\\(([\\w:-]+)\\))?\\s*(?:${TITLE})?(?:\\s+in\\s+(\\w+))?$`,
);
const JUNCTION = /^junction\s+(\w+)(?:\s+in\s+(\w+))?$/;
const EDGE =
  /^(\w+)(?:\{group\})?:([LRTB])\s*(<)?(?:--|-\[([^\]]*)\]-)(>)?\s*([LRTB]):(\w+)(?:\{group\})?$/;

interface Parsed {
  readonly nodes: Map<string, DiagramNode>;
  readonly edges: DiagramEdge[];
  readonly skipped: string[];
}

function node(type: string, text: string, data: Record<string, string>): DiagramNode {
  return { id: createId('n'), type, text, data };
}

function declare(result: Parsed, line: string): boolean {
  const group = GROUP.exec(line);
  const service = group ? null : SERVICE.exec(line);
  const junction = JUNCTION.exec(line);
  const match = group ?? service;
  if (match) {
    const [, key = '', icon, name, parent] = match;
    const data: Record<string, string> = {};
    if (parent) data.zone = parent;
    if (icon && !group && MERMAID_ICONS[icon]) data.icon = MERMAID_ICONS[icon];
    result.nodes.set(key, node(group ? ZONE_NODE : COMPONENT_NODE, name?.trim() || key, data));
    return true;
  }
  if (!junction) return false;
  const [, key = '', parent] = junction;
  result.nodes.set(key, node(JUNCTION_NODE, '', parent ? { zone: parent } : {}));
  return true;
}

function link(result: Parsed, line: string): boolean {
  const match = EDGE.exec(line);
  if (!match) return false;
  const [, from = '', , back, label, forward, , to = ''] = match;
  const source = result.nodes.get(from);
  const target = result.nodes.get(to);
  if (!source || !target) return false;
  const reversed = Boolean(back) && !forward;
  result.edges.push({
    id: createId('e'),
    type: back && forward ? BOTH : back || forward ? ARROW : LINE,
    source: (reversed ? target : source).id,
    target: (reversed ? source : target).id,
    data: label ? { label } : {},
  });
  return true;
}

/** Zonehenvisningerne var Mermaids navne; de byttes til elementernes id'er. */
function resolveZones(nodes: Map<string, DiagramNode>): DiagramNode[] {
  return [...nodes.values()].map((n) => {
    if (typeof n.data.zone !== 'string') return n;
    const zone = nodes.get(n.data.zone);
    const data = { ...n.data } as Record<string, string>;
    if (zone?.type === ZONE_NODE) data.zone = zone.id;
    else delete data.zone;
    return { ...n, data };
  });
}

export function fromMermaidArchitecture(source: string): ImportResult {
  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%') && !l.startsWith('```'));
  if (!/^architecture(-beta)?$/.test(lines[0] ?? '')) throw new Error(t('import.notArchitecture'));
  const parsed: Parsed = { nodes: new Map(), edges: [], skipped: [] };
  for (const line of lines.slice(1))
    if (!declare(parsed, line) && !link(parsed, line)) parsed.skipped.push(line);
  const doc: DiagramDocument = {
    ...createDocument({
      id: createId('doc'),
      diagramType: ARCHITECTURE_TYPE_ID,
      title: t('type.untitled'),
    }),
    nodes: resolveZones(parsed.nodes),
    edges: parsed.edges,
  };
  const command = moveNodes(doc, arrangeArchitecture(doc));
  return {
    document: command ? command.apply(doc).doc : doc,
    warnings: parsed.skipped.length
      ? [t('import.skipped', { lines: parsed.skipped.join(' | ') })]
      : [],
  };
}
