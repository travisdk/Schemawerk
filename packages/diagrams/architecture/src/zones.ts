// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  type DiagramDocument,
  type DiagramNode,
  type Rect,
  type TextMeasurer,
} from '@schemawerk/core';
import { nodePosition, unionRects } from '@schemawerk/diagram-common';
import { ZONE_NODE } from './constants';
import { measureComponent } from './measure';
import { childrenOf } from './model';

export const ZONE_STYLE = {
  font: { size: 14, weight: 700 },
  // Multipla af gitteret (8 px), så rammen ikke hopper når den bliver tom.
  title: 32,
  padding: 24,
  emptyWidth: 200,
  emptyHeight: 120,
} as const;

/** Ekstra luft en zone har på hver side (brugeren har trukket i kanten). */
export function zonePadding(zone: DiagramNode) {
  const value = (key: string) => {
    const v = zone.data[key];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  };
  return {
    left: value('padLeft'),
    right: value('padRight'),
    top: value('padTop'),
    bottom: value('padBottom'),
  };
}

/**
 * Bredden en zone mindst har: titlen står til venstre og slutter før midten, hvor en linje til et
 * enligt element går.
 */
export function titleWidth(zone: DiagramNode, measure: TextMeasurer = estimateTextWidth): number {
  return 2 * Math.ceil((measure(zone.text, ZONE_STYLE.font) + 20) / 8) * 8;
}

/** Rammen om indholdet (eller en tom ramme på zonens egen plads) med den ekstra luft. */
function frame(zone: DiagramNode, content: readonly Rect[], measure: TextMeasurer): Rect {
  const p = ZONE_STYLE.padding;
  let base: Rect;
  if (content.length === 0) {
    base = { ...nodePosition(zone), width: ZONE_STYLE.emptyWidth, height: ZONE_STYLE.emptyHeight };
  } else {
    const u = unionRects(content);
    base = {
      x: u.x - p,
      y: u.y - p - ZONE_STYLE.title,
      width: u.width + 2 * p,
      height: u.height + 2 * p + ZONE_STYLE.title,
    };
  }
  const missing = Math.max(0, titleWidth(zone, measure) - base.width);
  // En tom zone vokser kun mod højre, så dens plads (øverste venstre hjørne) ikke flytter sig.
  const shift = content.length === 0 ? 0 : missing / 2;
  base = { ...base, x: base.x - shift, width: base.width + missing };
  const extra = zonePadding(zone);
  return {
    x: base.x - extra.left,
    y: base.y - extra.top,
    width: base.width + extra.left + extra.right,
    height: base.height + extra.top + extra.bottom,
  };
}

/** Elementernes og zonernes rektangler (uden `exclude`, og dermed uden dens indhold). */
export function elementRects(
  doc: DiagramDocument,
  measure?: TextMeasurer,
  exclude?: string,
): Map<string, Rect> {
  const rects = new Map<string, Rect>();
  const visiting = new Set<string>();
  const rectOf = (node: DiagramNode): Rect => {
    const known = rects.get(node.id);
    if (known) return known;
    let rect: Rect;
    if (node.type === ZONE_NODE) {
      visiting.add(node.id);
      const content = childrenOf(doc, node.id)
        .filter((child) => child.id !== exclude && !visiting.has(child.id))
        .map(rectOf);
      visiting.delete(node.id);
      rect = frame(node, content, measure ?? estimateTextWidth);
    } else {
      const { width, height } = measureComponent(node, measure);
      rect = { ...nodePosition(node), width, height };
    }
    rects.set(node.id, rect);
    return rect;
  };
  for (const node of doc.nodes) if (node.id !== exclude) rectOf(node);
  return rects;
}

/** Zonernes rektangler. */
export function zoneRects(doc: DiagramDocument, exclude?: string): Map<string, Rect> {
  const all = elementRects(doc, undefined, exclude);
  const zones = new Map<string, Rect>();
  for (const node of doc.nodes) {
    const rect = all.get(node.id);
    if (node.type === ZONE_NODE && rect) zones.set(node.id, rect);
  }
  return zones;
}
