// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';
import { assignX } from './arrange-coords';
import { orderLayers } from './arrange-order';
import { packComponents, splitComponents } from './arrange-pack';
import { assignLayers } from './arrange-ranks';
import { snap } from './geometry';

export interface ArrangeNode {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

export interface ArrangeEdge {
  readonly source: string;
  readonly target: string;
  /**
   * Hvordan kanten påvirker lagene:
   * - 'up': målet lægges over kilden (fx generalisering: overklassen øverst)
   * - 'down': målet lægges under kilden (fx komposition: delen under helheden)
   * - 'none': intet krav; noden lægges ved sin nabo, helst i samme lag
   */
  readonly direction: 'up' | 'down' | 'none';
}

export const ARRANGE_GAPS = {
  /** Mellem elementer i et lag; mere, når en forbindelse går direkte imellem (plads til tekster). */
  column: 96,
  linked: 144,
  row: 96,
} as const;

/** Lagene må højst være så brede, at diagrammet bliver omtrent så bredt som en skærm i forhold til højden. */
const ASPECT = 1.8;
/** Pladsholdere for kanter, der springer lag over: smalle, og tæt på hinanden. */
const DUMMY = { width: 16, gap: 16, beside: 40 } as const;
const DUMMY_PREFIX = '\u0000dummy:';

const isDummy = (id: string) => id.startsWith(DUMMY_PREFIX);

/** Største bredde for et lag ud fra elementernes samlede areal. */
function rowLimit(nodes: readonly ArrangeNode[]): number {
  const area = nodes.reduce(
    (sum, n) => sum + (n.width + ARRANGE_GAPS.column) * (n.height + ARRANGE_GAPS.row),
    0,
  );
  return Math.max(...nodes.map((n) => n.width), Math.sqrt(area * ASPECT));
}

interface Links {
  readonly up: Map<string, string[]>;
  readonly down: Map<string, string[]>;
  readonly flat: Map<string, string[]>;
  readonly dummies: ArrangeNode[];
}

const push = (map: Map<string, string[]>, key: string, value: string) =>
  map.set(key, [...(map.get(key) ?? []), value]);

/** Naboer pr. lag; en kant der springer lag over, får en pladsholder i hvert mellemliggende lag. */
function linksOf(edges: readonly ArrangeEdge[], layer: Map<string, number>): Links {
  const links: Links = { up: new Map(), down: new Map(), flat: new Map(), dummies: [] };
  const vertical = (upper: string, lower: string) => {
    push(links.down, upper, lower);
    push(links.up, lower, upper);
  };
  edges.forEach((e, index) => {
    const [a, b] = [layer.get(e.source) ?? 0, layer.get(e.target) ?? 0];
    if (a === b) {
      push(links.flat, e.source, e.target);
      push(links.flat, e.target, e.source);
      return;
    }
    const [upper, lower] = a < b ? [e.source, e.target] : [e.target, e.source];
    let previous = upper;
    for (let r = Math.min(a, b) + 1; r < Math.max(a, b); r++) {
      const id = `${DUMMY_PREFIX}${index}:${r}`;
      links.dummies.push({ id, width: DUMMY.width, height: 0 });
      layer.set(id, r);
      vertical(previous, id);
      previous = id;
    }
    vertical(previous, lower);
  });
  return links;
}

/** Første rækkefølge: dybde-først ovenfra, så forbundne noder starter nær hinanden. */
function initialLayers(ids: readonly string[], layer: ReadonlyMap<string, number>, links: Links) {
  const layers: string[][] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    (layers[layer.get(id) ?? 0] ??= []).push(id);
    for (const next of [...(links.flat.get(id) ?? []), ...(links.down.get(id) ?? [])]) visit(next);
  };
  for (const id of ids) if ((layer.get(id) ?? 0) === 0) visit(id);
  for (const id of ids) visit(id);
  return Array.from(layers, (l) => l ?? []);
}

function gapOf(links: Links) {
  return (left: string, right: string) => {
    if (isDummy(left) && isDummy(right)) return DUMMY.gap;
    if (isDummy(left) || isDummy(right)) return DUMMY.beside;
    return links.flat.get(left)?.includes(right) ? ARRANGE_GAPS.linked : ARRANGE_GAPS.column;
  };
}

/** Én sammenhængende del: lag, rækkefølge og placering, med øverste venstre hjørne i (0, 0). */
function arrangeComponent(
  nodes: readonly ArrangeNode[],
  edges: readonly ArrangeEdge[],
): Map<string, Point> {
  const layer = assignLayers(nodes, edges, rowLimit(nodes), ARRANGE_GAPS.column);
  const links = linksOf(edges, layer);
  const all = [...nodes, ...links.dummies];
  const size = new Map(all.map((n) => [n.id, n]));
  const ordered = orderLayers(
    initialLayers(
      all.map((n) => n.id),
      layer,
      links,
    ),
    links,
  );
  const x = assignX(ordered, {
    ...links,
    width: (id) => size.get(id)?.width ?? 0,
    gap: gapOf(links),
    isDummy,
  });
  const positions = new Map<string, Point>();
  let y = 0;
  ordered.forEach((row, i) => {
    for (const id of row) {
      const n = size.get(id);
      if (n && !isDummy(id)) positions.set(id, { x: (x.get(id) ?? 0) - n.width / 2, y });
    }
    // Mellem lag med mange forbindelser skal linjerne have plads at løbe i.
    const between = row.reduce((sum, id) => sum + (links.down.get(id)?.length ?? 0), 0);
    const tallest = Math.max(0, ...row.map((id) => size.get(id)?.height ?? 0));
    if (i + 1 < ordered.length)
      y += tallest + ARRANGE_GAPS.row + Math.min(96, 6 * Math.max(0, between - 3));
  });
  return positions;
}

/**
 * Lagdelt auto-layout (Sugiyama): lag ud fra relationernes retning med en største bredde,
 * rækkefølgen i lagene med få krydsninger, og placeringer, der trækker forbundne elementer
 * mod hinanden. Usammenhængende dele lægges for sig og pakkes. Resultatet afhænger kun af
 * input (også rækkefølgen), så det er det samme hver gang. Bruges til import og «Arrangér».
 */
export function arrangeLayered(
  nodes: readonly ArrangeNode[],
  edges: readonly ArrangeEdge[],
): Map<string, Point> {
  const known = new Set(nodes.map((n) => n.id));
  const usable = edges.filter(
    (e) => e.source !== e.target && known.has(e.source) && known.has(e.target),
  );
  const parts = splitComponents(nodes, usable).map((part) => ({
    nodes: part.nodes,
    positions: arrangeComponent(part.nodes, part.edges),
  }));
  const placed = packComponents(parts, ASPECT, ARRANGE_GAPS.linked, ARRANGE_GAPS.row);
  const result = new Map<string, Point>();
  for (const [id, p] of placed) result.set(id, { x: snap(p.x), y: snap(p.y) });
  return result;
}
