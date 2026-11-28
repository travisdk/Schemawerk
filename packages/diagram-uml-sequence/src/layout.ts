import {
  estimateTextWidth,
  wrapText,
  type DiagramDocument,
  type DiagramNode,
  type EdgeLayout,
  type FontSpec,
  type LayoutOptions,
  type LayoutResult,
  type NodeLayout,
  type Point,
  type TextMeasurer,
} from '@diagrammix/core';
import { endShape, round2, unionRects, type RelationGeometry } from '@diagrammix/uml-common';
import { MESSAGES, PARTICIPANT_NODE, SEQ_ACTOR_NODE } from './constants';

export const SEQ_STYLE = {
  participantFont: { size: 14, weight: 600 } satisfies FontSpec,
  actorFont: { size: 13, weight: 600 } satisfies FontSpec,
  messageFont: { size: 12, weight: 400 } satisfies FontSpec,
  boxPaddingX: 16,
  boxHeight: 40,
  boxMinWidth: 96,
  maxNameWidth: 150,
  actorFigure: 52,
  actorGap: 6,
  line: 16,
  columnGap: 48,
  firstRow: 44,
  row: 48,
  bottom: 32,
  selfWidth: 36,
  selfHeight: 22,
} as const;

export interface ParticipantData {
  readonly kind: 'participant' | 'actor';
  readonly lines: readonly string[];
  /** Højden af selve hovedet (kassen eller figur + navn); resten er livslinjen. */
  readonly headerHeight: number;
}

export function participantData(layout: NodeLayout): ParticipantData {
  return layout.data as unknown as ParticipantData;
}

export function messageGeometry(layout: EdgeLayout): RelationGeometry {
  return layout.data as unknown as RelationGeometry;
}

export function isParticipant(node: DiagramNode): boolean {
  return node.type === PARTICIPANT_NODE || node.type === SEQ_ACTOR_NODE;
}

export function measureHeader(
  node: DiagramNode,
  measure: TextMeasurer = estimateTextWidth,
): { width: number; height: number; lines: string[] } {
  const actor = node.type === SEQ_ACTOR_NODE;
  const font = actor ? SEQ_STYLE.actorFont : SEQ_STYLE.participantFont;
  const lines = wrapText(node.text || ' ', SEQ_STYLE.maxNameWidth, font, measure);
  const textWidth = Math.max(0, ...lines.map((l) => Math.ceil(measure(l, font))));
  if (actor) {
    return {
      width: Math.max(60, textWidth + 8),
      height: SEQ_STYLE.actorFigure + SEQ_STYLE.actorGap + lines.length * SEQ_STYLE.line,
      lines,
    };
  }
  return {
    width: Math.max(SEQ_STYLE.boxMinWidth, textWidth + 2 * SEQ_STYLE.boxPaddingX),
    height: Math.max(SEQ_STYLE.boxHeight, lines.length * SEQ_STYLE.line + 16),
    lines,
  };
}

const labelOf = (data: Record<string, unknown>) =>
  typeof data.label === 'string' ? data.label : '';

function pathOf(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${round2(p.x)} ${round2(p.y)}`).join(' ');
}

/**
 * Sekvensdiagrammer har fast layout: deltagerne står på række i dokumentets
 * rækkefølge med livslinjer ned til bunden, og hver besked har sin egen
 * række i tidsorden (kanternes rækkefølge). Afstanden mellem deltagerne
 * tilpasses beskedernes tekster.
 */
export function layoutSequenceDiagram(
  doc: DiagramDocument,
  options: LayoutOptions = {},
): LayoutResult {
  const measure = options.measureText ?? estimateTextWidth;
  const participants = doc.nodes.filter(isParticipant);
  const headers = participants.map((p) => measureHeader(p, options.measureText));
  const index = new Map(participants.map((p, i) => [p.id, i]));
  const messages = doc.edges.filter(
    (e) => MESSAGES[e.type] && index.has(e.source) && index.has(e.target),
  );
  const textWidth = (text: string) => Math.ceil(measure(text, SEQ_STYLE.messageFont));

  // Mindsteafstand mellem nabo-livslinjer: plads til hovederne og beskeder imellem dem.
  const need = participants.map(() => 0);
  for (const m of messages) {
    const a = index.get(m.source) ?? 0;
    const b = index.get(m.target) ?? 0;
    const w = textWidth(labelOf(m.data));
    if (a === b) need[a] = Math.max(need[a] ?? 0, SEQ_STYLE.selfWidth + w + 24);
    else if (Math.abs(a - b) === 1) {
      const left = Math.min(a, b);
      need[left] = Math.max(need[left] ?? 0, w + 40);
    }
  }
  const centers: number[] = [];
  participants.forEach((_, i) => {
    const w = headers[i]?.width ?? 0;
    if (i === 0) {
      centers.push(w / 2);
      return;
    }
    const prev = headers[i - 1]?.width ?? 0;
    const gap = Math.max(prev / 2 + w / 2 + SEQ_STYLE.columnGap, need[i - 1] ?? 0);
    centers.push((centers[i - 1] ?? 0) + gap);
  });

  const headerHeight = Math.max(SEQ_STYLE.boxHeight, ...headers.map((h) => h.height));
  // Rækker i tidsorden; en besked til sig selv giver ekstra luft til næste række.
  const rows: number[] = [];
  let nextY = headerHeight + SEQ_STYLE.firstRow;
  for (const m of messages) {
    rows.push(nextY);
    nextY += SEQ_STYLE.row + (m.source === m.target ? SEQ_STYLE.selfHeight : 0);
  }
  const rowY = (i: number) => rows[i] ?? headerHeight + SEQ_STYLE.firstRow;
  const bottom =
    (messages.length > 0 ? nextY - SEQ_STYLE.row : rowY(0)) +
    SEQ_STYLE.bottom +
    (messages.length > 0 ? SEQ_STYLE.selfHeight : 0);

  const nodes = new Map<string, NodeLayout>();
  participants.forEach((p, i) => {
    const h = headers[i];
    const cx = centers[i] ?? 0;
    if (!h) return;
    nodes.set(p.id, {
      id: p.id,
      x: cx - h.width / 2,
      y: headerHeight - h.height,
      width: h.width,
      height: bottom - (headerHeight - h.height),
      passThrough: true,
      data: {
        kind: p.type === SEQ_ACTOR_NODE ? 'actor' : 'participant',
        lines: h.lines,
        headerHeight: h.height,
      } satisfies ParticipantData as unknown as Record<string, unknown>,
    });
  });

  const edges = new Map<string, EdgeLayout>();
  messages.forEach((m, row) => {
    const kind = MESSAGES[m.type];
    if (!kind) return;
    const sx = centers[index.get(m.source) ?? 0] ?? 0;
    const tx = centers[index.get(m.target) ?? 0] ?? 0;
    const y = rowY(row);
    const label = labelOf(m.data);
    const labels = { label, sourceLabel: '', targetLabel: '' };
    let geometry: RelationGeometry;
    if (m.source === m.target) {
      const corner = { x: sx + SEQ_STYLE.selfWidth, y };
      const tip = { x: sx + 1, y: y + SEQ_STYLE.selfHeight };
      const end = endShape(kind.style.targetEnd, tip, { x: -1, y: 0 });
      geometry = {
        ...kind.style,
        ...labels,
        linePath: pathOf([{ x: sx, y }, corner, { x: corner.x, y: tip.y }, end.lineEnd]),
        sourcePoint: { x: sx, y },
        targetPoint: tip,
        sourceShape: { path: '', fill: 'none' },
        targetShape: end.shape,
        labelPoint: { x: corner.x + 8 + textWidth(label) / 2, y: y + SEQ_STYLE.selfHeight / 2 },
        sourceLabelPoint: { x: sx, y },
        targetLabelPoint: tip,
      };
    } else {
      const dir = tx > sx ? 1 : -1;
      const tip = { x: tx - dir, y };
      const end = endShape(kind.style.targetEnd, tip, { x: dir, y: 0 });
      geometry = {
        ...kind.style,
        ...labels,
        linePath: pathOf([{ x: sx, y }, end.lineEnd]),
        sourcePoint: { x: sx, y },
        targetPoint: tip,
        sourceShape: { path: '', fill: 'none' },
        targetShape: end.shape,
        labelPoint: { x: (sx + tx) / 2, y: y - 11 },
        sourceLabelPoint: { x: sx, y },
        targetLabelPoint: tip,
      };
    }
    edges.set(m.id, {
      id: m.id,
      source: m.source,
      target: m.target,
      sourcePoint: geometry.sourcePoint,
      targetPoint: geometry.targetPoint,
      data: geometry as unknown as Record<string, unknown>,
    });
  });

  const labelBoxes = [...edges.values()].map((e) => {
    const g = messageGeometry(e);
    const w = textWidth(g.label);
    return { x: g.labelPoint.x - w / 2, y: g.labelPoint.y - 8, width: w, height: 16 };
  });
  return { nodes, edges, bounds: unionRects([...nodes.values(), ...labelBoxes]) };
}

/** Hvilken position (række) en besked har, og hvor mange der er. */
export function messageOrder(doc: DiagramDocument): string[] {
  const ids = new Set(doc.nodes.filter(isParticipant).map((n) => n.id));
  return doc.edges
    .filter((e) => MESSAGES[e.type] && ids.has(e.source) && ids.has(e.target))
    .map((e) => e.id);
}
