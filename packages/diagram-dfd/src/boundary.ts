// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, NodeLayout } from '@schemawerk/core';
import { FRAME_ID, FRAME_NODE, PORT_NODE, portId } from './constants';
import { t } from './messages';
import { boundaryOf, flowName, nodeById, numberOf, parentFlows } from './model';
import { unattachedFlows } from './validate';

export const FRAME = { padX: 190, padY: 80, minWidth: 560, minHeight: 320, header: 30 } as const;
export const PORT = { width: 150, height: 44, gap: 24 } as const;

export interface PortData {
  readonly kind: 'port';
  /** Navnet på strømmen; tom når den ikke har et. */
  readonly name: string;
  /** «fra Kunde» eller «til Lager». */
  readonly other: string;
  readonly input: boolean;
  /** Strømmen er endnu ikke ført ind i underdiagrammet, selv om det har indhold. */
  readonly missing: boolean;
}

export interface FrameData {
  readonly kind: 'frame';
  readonly title: string;
}

const virtual = (id: string, type: string, text: string): DiagramNode => ({
  id,
  type,
  text,
  data: {},
});

function frameRect(elements: readonly NodeLayout[]) {
  const xs = elements.flatMap((n) => [n.x, n.x + n.width]);
  const ys = elements.flatMap((n) => [n.y, n.y + n.height]);
  const [left, right] = elements.length ? [Math.min(...xs), Math.max(...xs)] : [0, 0];
  const [top, bottom] = elements.length ? [Math.min(...ys), Math.max(...ys)] : [0, 0];
  const width = Math.max(FRAME.minWidth, right - left + 2 * FRAME.padX);
  const height = Math.max(FRAME.minHeight, bottom - top + 2 * FRAME.padY);
  return { x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height };
}

/** Strømmene ordnet efter højden på de elementer, de er ført ind til, så linjerne ikke krydser. */
function inHeightOrder(
  doc: DiagramDocument,
  flows: ReturnType<typeof parentFlows>,
  elements: readonly NodeLayout[],
) {
  const height = (edgeId: string) => {
    const inner = doc.edges
      .filter((e) => boundaryOf(e) === edgeId)
      .flatMap((e) => elements.filter((n) => n.id === e.source || n.id === e.target));
    if (inner.length === 0) return Infinity;
    return inner.reduce((sum, n) => sum + n.y + n.height / 2, 0) / inner.length;
  };
  return [...flows].sort((a, b) => height(a.edge.id) - height(b.edge.id) || 0);
}

/** Portene på én side af rammen, fordelt lodret og centreret på kanten. */
function ports(
  doc: DiagramDocument,
  scope: string,
  input: boolean,
  rect: ReturnType<typeof frameRect>,
  elements: readonly NodeLayout[],
): NodeLayout[] {
  const flows = inHeightOrder(
    doc,
    parentFlows(doc, scope).filter((f) => f.input === input),
    elements,
  );
  const missing = new Set(unattachedFlows(doc, scope).map((f) => f.edge.id));
  const step = Math.max(PORT.height + PORT.gap, rect.height / (flows.length + 1));
  const first = rect.y + rect.height / 2 - (step * (flows.length - 1)) / 2;
  return flows.map(({ edge }, i) => {
    const other = nodeById(doc, input ? edge.source : edge.target)?.text ?? '';
    const data: PortData = {
      kind: 'port',
      name: flowName(edge),
      other: t(input ? 'port.from' : 'port.to', { name: other }),
      input,
      missing: missing.has(edge.id),
    };
    const id = portId(edge.id);
    return {
      id,
      x: (input ? rect.x : rect.x + rect.width) - PORT.width / 2,
      y: first + i * step - PORT.height / 2,
      width: PORT.width,
      height: PORT.height,
      virtual: virtual(id, PORT_NODE, data.name),
      data: data as unknown as Record<string, unknown>,
    };
  });
}

/** Rammen om underdiagrammet og forælderens strømme ind og ud på dens kant. */
export function boundaryLayout(
  doc: DiagramDocument,
  scope: string,
  elements: readonly NodeLayout[],
): NodeLayout[] {
  const process = nodeById(doc, scope);
  if (!process) return [];
  const rect = frameRect(elements);
  const data: FrameData = { kind: 'frame', title: `${numberOf(doc, process)} ${process.text}` };
  const frame: NodeLayout = {
    id: FRAME_ID,
    ...rect,
    zIndex: -1,
    passThrough: true,
    connectable: false,
    virtual: virtual(FRAME_ID, FRAME_NODE, process.text),
    data: data as unknown as Record<string, unknown>,
  };
  const side = (input: boolean) => ports(doc, scope, input, rect, elements);
  return [frame, ...side(true), ...side(false)];
}
