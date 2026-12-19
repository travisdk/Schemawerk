// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode } from '@schemawerk/core';
import { ZONE_NODE } from './constants';

const text = (node: DiagramNode, key: string) =>
  typeof node.data[key] === 'string' ? (node.data[key] as string) : '';

export const descriptionOf = (node: DiagramNode) => text(node, 'description');

export const iconOf = (node: DiagramNode): string | null => text(node, 'icon') || null;

export const zoneOf = (node: DiagramNode): string | null => text(node, 'zone') || null;

export const isZone = (node: DiagramNode | undefined) => node?.type === ZONE_NODE;

export const childrenOf = (doc: DiagramDocument, zoneId: string | null) =>
  doc.nodes.filter((n) => zoneOf(n) === zoneId);

/** Zonens indhold i alle dybder (uden zonen selv). */
export function descendantsOf(doc: DiagramDocument, zoneId: string): DiagramNode[] {
  const seen = new Set<string>([zoneId]);
  const result: DiagramNode[] = [];
  const queue = [zoneId];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const node of childrenOf(doc, id)) {
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      result.push(node);
      if (isZone(node)) queue.push(node.id);
    }
  }
  return result;
}

/** Zonerne et element ligger i, nærmeste først (stopper ved en ring). */
export function ancestorsOf(doc: DiagramDocument, id: string): string[] {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const result: string[] = [];
  let node = byId.get(id);
  while (node) {
    const zone = zoneOf(node);
    if (!zone || zone === id || result.includes(zone)) break;
    result.push(zone);
    node = byId.get(zone);
  }
  return result;
}

/** Navn og beskrivelse samlet: navnet på første linje, beskrivelsen derefter. */
export function splitText(value: string): { name: string; description: string } {
  const [first = '', ...rest] = value.split('\n');
  return {
    name: first.replace(/\s+/g, ' ').trim(),
    description: rest
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n'),
  };
}
