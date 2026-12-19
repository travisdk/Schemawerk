// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, Point } from '@schemawerk/core';
import { ARROW, BOTH, JUNCTION_NODE, PERSON_NODE, ZONE_NODE } from './constants';
import { elementRects } from './zones';
import { mermaidIcon } from './mermaid-icons';
import { t } from './messages';
import { descriptionOf, iconOf, zoneOf } from './model';

/** Titler med andet end bogstaver, tal, mellemrum og - _ . & skrives i anførselstegn. */
const PLAIN = /^[A-Za-z0-9_ ]+$/;
const title = (value: string) => {
  const clean = value.replace(/\n/g, ' ').replace(/[[\]"]/g, '');
  return PLAIN.test(clean) ? `[${clean}]` : `["${clean}"]`;
};

const PREFIX: Readonly<Record<string, string>> = { [ZONE_NODE]: 'g', [JUNCTION_NODE]: 'j' };

function idsOf(doc: DiagramDocument): Map<string, string> {
  const counts = new Map<string, number>();
  return new Map(
    doc.nodes.map((n) => {
      const prefix = PREFIX[n.type] ?? 's';
      const next = (counts.get(prefix) ?? 0) + 1;
      counts.set(prefix, next);
      return [n.id, `${prefix}${next}`];
    }),
  );
}

/** Zonerne ydre først, så en underzone altid erklæres efter sin forælder. */
function zonesInOrder(doc: DiagramDocument, parent: string | null): DiagramNode[] {
  return doc.nodes
    .filter((n) => n.type === ZONE_NODE && zoneOf(n) === parent)
    .flatMap((n) => [n, ...zonesInOrder(doc, n.id)]);
}

function declarations(doc: DiagramDocument, ids: ReadonlyMap<string, string>): string[] {
  const inside = (node: DiagramNode) => {
    const zone = zoneOf(node);
    return zone && ids.has(zone) ? ` in ${ids.get(zone)}` : '';
  };
  const zones = zonesInOrder(doc, null).map(
    (z) => `    group ${ids.get(z.id)}${title(z.text)}${inside(z)}`,
  );
  const rest = doc.nodes
    .filter((n) => n.type !== ZONE_NODE)
    .map((n) => {
      if (n.type === JUNCTION_NODE) return `    junction ${ids.get(n.id)}${inside(n)}`;
      const icon = mermaidIcon(iconOf(n)).icon;
      return `    service ${ids.get(n.id)}${icon ? `(${icon})` : ''}${title(n.text)}${inside(n)}`;
    });
  return [...zones, ...rest];
}

/** Hvilke sider forbindelsen går ud og ind ad, ud fra elementernes placering. */
function sides(from: Point, to: Point): [string, string] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['R', 'L'] : ['L', 'R'];
  return dy >= 0 ? ['B', 'T'] : ['T', 'B'];
}

function links(doc: DiagramDocument, ids: ReadonlyMap<string, string>): string[] {
  const rects = elementRects(doc);
  const center = (id: string) => {
    const r = rects.get(id);
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: 0, y: 0 };
  };
  return doc.edges.map((e) => {
    const [out, into] = sides(center(e.source), center(e.target));
    const arrow = e.type === BOTH ? '<-->' : e.type === ARROW ? '-->' : '--';
    return `    ${ids.get(e.source)}:${out} ${arrow} ${into}:${ids.get(e.target)}`;
  });
}

export function toMermaidArchitecture(doc: DiagramDocument): string {
  const ids = idsOf(doc);
  return ['architecture-beta', ...declarations(doc, ids), ...links(doc, ids), ''].join('\n');
}

/** Det architecture-beta ikke kan vise. */
export function mermaidWarnings(doc: DiagramDocument): string[] {
  const warnings: string[] = [];
  const labels = doc.edges.filter((e) => typeof e.data.label === 'string' && e.data.label).length;
  if (labels > 0) warnings.push(t('export.lostText', { count: labels }));
  const elements = doc.nodes.filter((n) => n.type !== JUNCTION_NODE);
  if (elements.some((n) => descriptionOf(n))) warnings.push(t('export.lostDescription'));
  if (elements.some((n) => typeof n.data.color === 'string')) warnings.push(t('export.lostColor'));
  if (elements.some((n) => n.type === PERSON_NODE)) warnings.push(t('export.lostPersons'));
  for (const node of elements) {
    if (node.type === ZONE_NODE || node.type === PERSON_NODE) continue;
    const { icon, exact } = mermaidIcon(iconOf(node));
    if (exact) continue;
    warnings.push(
      icon
        ? t('export.approxIcon', { name: node.text, icon })
        : t('export.noIcon', { name: node.text }),
    );
  }
  const special = elements.filter((n) => !PLAIN.test(n.text)).map((n) => n.text);
  if (special.length > 0) warnings.push(t('export.renamed', { names: special.join(', ') }));
  return warnings;
}
