// Copyright (c) 2026 Henrik Juhl. All rights reserved.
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
} from '@schemawerk/core';
import { endShape, round2, unionRects, type RelationGeometry } from '@schemawerk/uml-common';
import {
  ACTIVATIONS_KEY,
  ELSE_NODE,
  FRAGMENT_NODE,
  FRAGMENT_OPERATORS,
  MESSAGES,
  REF_EDGE,
  SEQ_ACTOR_NODE,
} from './constants';
import {
  computeActivations,
  operatorOf,
  sequenceStructure,
  type SequenceStructure,
} from './structure';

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
  /** Aktiveringsbjælkens bredde og forskydning pr. indlejret bjælke. */
  barWidth: 10,
  barShift: 6,
  /** Rammer: fanen med operatoren og luften en rammekant/else-linje tager. */
  frameFont: { size: 12, weight: 700 } satisfies FontSpec,
  guardFont: { size: 12, weight: 400 } satisfies FontSpec,
  tabHeight: 20,
  frameOpen: 26,
  frameAbove: 30,
  frameBelow: 16,
  frameClose: 10,
  frameMargin: 16,
  /** ref-rammer: højde, ekstra plads i rækken og luft ud over de dækkede livslinjer. */
  refHeight: 44,
  refExtra: 24,
  refOverhang: 28,
} as const;

/** Er aktiveringsbjælkerne slået fra for hele diagrammet? */
export function activationsOff(doc: DiagramDocument): boolean {
  return doc.styles['@document']?.[ACTIVATIONS_KEY] === 'off';
}

/** Geometrien for en ref-ramme (kantens data). */
export interface RefGeometry {
  readonly kind: 'ref';
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly tabWidth: number;
}

export function refGeometry(layout: EdgeLayout): RefGeometry | null {
  const data = layout.data as unknown as RefGeometry;
  return data.kind === 'ref' ? data : null;
}

export interface ParticipantData {
  readonly kind: 'participant' | 'actor';
  readonly lines: readonly string[];
  /** Højden af selve hovedet (kassen eller figur + navn); resten er livslinjen. */
  readonly headerHeight: number;
  /** Aktiveringsbjælker; x er venstre kant i forhold til livslinjen, y i forhold til nodens top. */
  readonly bars: readonly { x: number; y: number; height: number }[];
}

export interface FragmentData {
  readonly kind: 'fragment' | 'else';
  readonly operator: string;
  readonly guard: string;
  /** Fanens bredde (kun for fragmenter). */
  readonly tabWidth: number;
  /** Teksten er et navn (group), ikke en betingelse: vises uden [ ]. */
  readonly named?: boolean;
}

export function fragmentData(layout: NodeLayout): FragmentData {
  return layout.data as unknown as FragmentData;
}

export function participantData(layout: NodeLayout): ParticipantData {
  return layout.data as unknown as ParticipantData;
}

export function messageGeometry(layout: EdgeLayout): RelationGeometry {
  return layout.data as unknown as RelationGeometry;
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

interface Bar {
  readonly participant: string;
  readonly top: number;
  readonly bottom: number;
  readonly depth: number;
}

/** Rammer der begynder ved hver række (yderst først) og slutter ved hver række (inderst først). */
function frameEvents(s: SequenceStructure) {
  const opening = new Map<number, string[]>();
  const closing = new Map<number, string[]>();
  const depth = (container: string) => s.depthOf.get(s.fragmentOf.get(container) ?? '') ?? 0;
  const add = (map: Map<number, string[]>, row: number | undefined, id: string) => {
    if (row !== undefined) map.set(row, [...(map.get(row) ?? []), id]);
  };
  for (const f of s.fragments) {
    const rows = s.fragmentRows.get(f.id);
    if (!rows?.length) continue;
    add(opening, rows[0], f.id);
    add(closing, rows.at(-1), f.id);
    for (const o of (s.operands.get(f.id) ?? []).slice(1))
      add(opening, s.containerRows.get(o)?.[0], o);
  }
  for (const list of opening.values()) list.sort((a, b) => depth(a) - depth(b));
  for (const list of closing.values()) list.sort((a, b) => depth(b) - depth(a));
  return { opening, closing };
}

/**
 * Sekvensdiagrammer har fast layout: deltagerne står på række i dokumentets
 * rækkefølge med livslinjer ned til bunden, og hver besked har sin egen
 * række i tidsorden (kanternes rækkefølge). Afstanden mellem deltagerne
 * tilpasses beskedernes tekster. Rammer (fragmenter) giver luft over og
 * under deres beskeder, og aktiveringsbjælker udledes af kald og svar.
 */
export function layoutSequenceDiagram(
  doc: DiagramDocument,
  options: LayoutOptions = {},
): LayoutResult {
  const measure = options.measureText ?? estimateTextWidth;
  const s = sequenceStructure(doc);
  const { participants, messages } = s;
  const headers = participants.map((p) => measureHeader(p, options.measureText));
  const index = new Map(participants.map((p, i) => [p.id, i]));
  const textWidth = (text: string, font: FontSpec = SEQ_STYLE.messageFont) =>
    Math.ceil(measure(text, font));

  // Mindsteafstand mellem nabo-livslinjer: plads til hovederne og beskeder imellem dem.
  const need = participants.map(() => 0);
  for (const m of messages) {
    if (m.type === REF_EDGE) continue;
    const a = index.get(m.source) ?? 0;
    const b = index.get(m.target) ?? 0;
    const w = textWidth(labelOf(m.data));
    if (a === b) need[a] = Math.max(need[a] ?? 0, SEQ_STYLE.selfWidth + w + 36);
    else if (Math.abs(a - b) === 1) {
      const left = Math.min(a, b);
      need[left] = Math.max(need[left] ?? 0, w + 48);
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
  const centerOf = (id: string) => centers[index.get(id) ?? 0] ?? 0;

  const headerHeight = Math.max(SEQ_STYLE.boxHeight, ...headers.map((h) => h.height));
  const selfExtra = (row: number) => {
    const m = messages[row];
    if (m?.type === REF_EDGE) return SEQ_STYLE.refExtra;
    return m && m.source === m.target ? SEQ_STYLE.selfHeight : 0;
  };

  // Rækker i tidsorden; rammekanter og else-linjer får deres egen luft.
  const { opening, closing } = frameEvents(s);
  const rows: number[] = [];
  const frameTop = new Map<string, number>();
  const frameBottom = new Map<string, number>();
  let nextY = headerHeight + SEQ_STYLE.firstRow;
  messages.forEach((_, row) => {
    for (const id of opening.get(row) ?? []) {
      frameTop.set(id, nextY - SEQ_STYLE.frameAbove);
      nextY += SEQ_STYLE.frameOpen;
    }
    const y = nextY;
    rows.push(y);
    nextY += SEQ_STYLE.row + selfExtra(row);
    const closes = closing.get(row) ?? [];
    closes.forEach((id, k) =>
      frameBottom.set(id, y + selfExtra(row) + SEQ_STYLE.frameBelow + k * SEQ_STYLE.frameClose),
    );
    nextY += closes.length * SEQ_STYLE.frameClose;
  });
  const rowY = (i: number) => rows[i] ?? headerHeight + SEQ_STYLE.firstRow;

  // Aktiveringsbjælker i diagramkoordinater.
  const lastY = new Map<string, number>();
  messages.forEach((m, row) => {
    if (m.type === REF_EDGE) return;
    const y = rowY(row) + selfExtra(row);
    lastY.set(m.source, y);
    lastY.set(m.target, y);
  });
  const activations = activationsOff(doc) ? [] : computeActivations(messages);
  const bars: Bar[] = activations.map((a) => {
    const y = rowY(a.startRow);
    if (a.self) {
      const top = y + SEQ_STYLE.selfHeight - 4;
      return { participant: a.participant, top, bottom: top + 18, depth: a.depth };
    }
    const bottom =
      a.endRow !== null ? rowY(a.endRow) : Math.max(y + 24, (lastY.get(a.participant) ?? y) + 12);
    return { participant: a.participant, top: y, bottom, depth: a.depth };
  });
  /** Hvor en pil møder livslinjen: på den øverste aktive bjælkes kant, ellers på linjen. */
  const lifelineX = (id: string, y: number, side: 1 | -1): number | null => {
    const depth = bars
      .filter((b) => b.participant === id && b.top <= y && y <= b.bottom)
      .reduce((d, b) => Math.max(d, b.depth + 1), 0);
    return depth === 0
      ? null
      : centerOf(id) + (depth - 1) * SEQ_STYLE.barShift + (side * SEQ_STYLE.barWidth) / 2;
  };

  let bottom =
    (messages.length > 0 ? nextY - SEQ_STYLE.row : rowY(0)) +
    SEQ_STYLE.bottom +
    (messages.length > 0 ? SEQ_STYLE.selfHeight : 0);
  for (const b of bars) bottom = Math.max(bottom, b.bottom + 16);
  for (const b of frameBottom.values()) bottom = Math.max(bottom, b + 20);

  const nodes = new Map<string, NodeLayout>();
  participants.forEach((p, i) => {
    const h = headers[i];
    const cx = centers[i] ?? 0;
    if (!h) return;
    const y = headerHeight - h.height;
    nodes.set(p.id, {
      id: p.id,
      x: cx - h.width / 2,
      y,
      width: h.width,
      height: bottom - y,
      passThrough: true,
      data: {
        kind: p.type === SEQ_ACTOR_NODE ? 'actor' : 'participant',
        lines: h.lines,
        headerHeight: h.height,
        bars: bars
          .filter((b) => b.participant === p.id)
          .map((b) => ({
            x: b.depth * SEQ_STYLE.barShift - SEQ_STYLE.barWidth / 2,
            y: b.top - y,
            height: b.bottom - b.top,
          })),
      } satisfies ParticipantData as unknown as Record<string, unknown>,
    });
  });

  const edges = new Map<string, EdgeLayout>();
  const spans: { lo: number; hi: number }[] = [];
  messages.forEach((m, row) => {
    if (m.type === REF_EDGE) {
      // ref: en ramme hen over de dækkede livslinjer, med mærket «ref» i en fane.
      const [a, b] = [centerOf(m.source), centerOf(m.target)].sort((p, q) => p - q) as [
        number,
        number,
      ];
      const label = labelOf(m.data);
      const tabWidth = textWidth('ref', SEQ_STYLE.frameFont) + 18;
      const width = Math.max(
        b - a + 2 * SEQ_STYLE.refOverhang,
        tabWidth + textWidth(label || ' ', SEQ_STYLE.participantFont) + 40,
      );
      const x = (a + b) / 2 - width / 2;
      const top = rowY(row) - 16;
      const ref: RefGeometry = {
        kind: 'ref',
        label,
        x,
        y: top,
        width,
        height: SEQ_STYLE.refHeight,
        tabWidth,
      };
      spans[row] = { lo: x, hi: x + width };
      edges.set(m.id, {
        id: m.id,
        source: m.source,
        target: m.target,
        sourcePoint: { x, y: top + SEQ_STYLE.refHeight / 2 },
        targetPoint: { x: x + width, y: top + SEQ_STYLE.refHeight / 2 },
        // Over livslinjerne (som i UML), under rammerne.
        zIndex: 1,
        data: ref as unknown as Record<string, unknown>,
      });
      return;
    }
    const kind = MESSAGES[m.type];
    if (!kind) return;
    const sx = centerOf(m.source);
    const tx = centerOf(m.target);
    const y = rowY(row);
    const label = labelOf(m.data);
    const w = textWidth(label);
    const labels = { label, sourceLabel: '', targetLabel: '' };
    let geometry: RelationGeometry;
    if (m.source === m.target) {
      const start = { x: lifelineX(m.source, y, 1) ?? sx, y };
      const tipY = y + SEQ_STYLE.selfHeight;
      const tip = { x: lifelineX(m.source, tipY, 1) ?? sx + 1, y: tipY };
      const corner = { x: Math.max(start.x, tip.x) + SEQ_STYLE.selfWidth, y };
      const end = endShape(kind.style.targetEnd, tip, { x: -1, y: 0 });
      geometry = {
        ...kind.style,
        ...labels,
        linePath: pathOf([start, corner, { x: corner.x, y: tip.y }, end.lineEnd]),
        sourcePoint: start,
        targetPoint: tip,
        sourceShape: { path: '', fill: 'none' },
        targetShape: end.shape,
        labelPoint: { x: corner.x + 8 + w / 2, y: y + SEQ_STYLE.selfHeight / 2 },
        midPoint: { x: corner.x, y: y + SEQ_STYLE.selfHeight / 2 },
        sourceLabelPoint: start,
        targetLabelPoint: tip,
      };
      spans[row] = { lo: sx, hi: corner.x + 8 + w };
    } else {
      const dir = tx > sx ? 1 : -1;
      const start = { x: lifelineX(m.source, y, dir) ?? sx, y };
      const tip = { x: lifelineX(m.target, y, dir === 1 ? -1 : 1) ?? tx - dir, y };
      const end = endShape(kind.style.targetEnd, tip, { x: dir, y: 0 });
      const mid = (sx + tx) / 2;
      geometry = {
        ...kind.style,
        ...labels,
        linePath: pathOf([start, end.lineEnd]),
        sourcePoint: start,
        targetPoint: tip,
        sourceShape: { path: '', fill: 'none' },
        targetShape: end.shape,
        labelPoint: { x: mid, y: y - 11 },
        midPoint: { x: mid, y },
        sourceLabelPoint: start,
        targetLabelPoint: tip,
      };
      spans[row] = {
        lo: Math.min(sx, tx, mid - w / 2),
        hi: Math.max(sx, tx, mid + w / 2),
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

  // Rammer: inderste først, så de ydre kan omslutte dem med en margen.
  const frames = new Map<string, { x: number; width: number }>();
  const ordered = s.fragments
    .filter((f) => s.fragmentRows.get(f.id)?.length && frameTop.has(f.id))
    .sort((a, b) => (s.depthOf.get(b.id) ?? 0) - (s.depthOf.get(a.id) ?? 0));
  for (const f of ordered) {
    const operands = s.operands.get(f.id) ?? [f.id];
    let lo = Infinity;
    let hi = -Infinity;
    for (const row of s.fragmentRows.get(f.id) ?? []) {
      lo = Math.min(lo, spans[row]?.lo ?? lo);
      hi = Math.max(hi, spans[row]?.hi ?? hi);
    }
    for (const g of s.fragments) {
      const inner = frames.get(g.id);
      if (!inner || !operands.includes(s.parentOf.get(g.id) ?? '')) continue;
      lo = Math.min(lo, inner.x);
      hi = Math.max(hi, inner.x + inner.width);
    }
    lo -= SEQ_STYLE.frameMargin;
    hi += SEQ_STYLE.frameMargin;
    const operator = operatorOf(f);
    const tabWidth = textWidth(operator, SEQ_STYLE.frameFont) + 18;
    const guardWidth = (text: string) => (text ? textWidth(`[${text}]`, SEQ_STYLE.guardFont) : 0);
    const wanted = Math.max(
      tabWidth + guardWidth(f.text) + 24,
      ...operands.slice(1).map((o) => guardWidth(s.nodeById.get(o)?.text ?? '') + 24),
    );
    const width = Math.max(hi - lo, wanted);
    frames.set(f.id, { x: lo, width });
    const depth = s.depthOf.get(f.id) ?? 0;
    const top = frameTop.get(f.id) ?? 0;
    const common = { passThrough: true, connectable: false, zIndex: 2 + depth } as const;
    nodes.set(f.id, {
      id: f.id,
      x: lo,
      y: top,
      width,
      height: (frameBottom.get(f.id) ?? top) - top,
      ...common,
      data: {
        kind: 'fragment',
        operator,
        guard: f.text,
        tabWidth,
        ...(FRAGMENT_OPERATORS[operator]?.named ? { named: true } : {}),
      } satisfies FragmentData as unknown as Record<string, unknown>,
    });
    for (const o of operands.slice(1)) {
      const y = frameTop.get(o);
      if (y === undefined) continue;
      nodes.set(o, {
        id: o,
        x: lo,
        y,
        width,
        height: SEQ_STYLE.tabHeight,
        ...common,
        data: {
          kind: 'else',
          operator,
          guard: s.nodeById.get(o)?.text ?? '',
          tabWidth: 0,
        } satisfies FragmentData as unknown as Record<string, unknown>,
      });
    }
  }

  const labelBoxes = [...edges.values()].map((e) => {
    const ref = refGeometry(e);
    if (ref) return { x: ref.x, y: ref.y, width: ref.width, height: ref.height };
    const g = messageGeometry(e);
    const w = textWidth(g.label);
    return { x: g.labelPoint.x - w / 2, y: g.labelPoint.y - 8, width: w, height: 16 };
  });
  return { nodes, edges, bounds: unionRects([...nodes.values(), ...labelBoxes]) };
}

export function isFrame(node: DiagramNode): boolean {
  return node.type === FRAGMENT_NODE || node.type === ELSE_NODE;
}

/** Beskedernes rækkefølge i tiden (id'er). */
export function messageOrder(doc: DiagramDocument): string[] {
  return sequenceStructure(doc).messages.map((e) => e.id);
}
