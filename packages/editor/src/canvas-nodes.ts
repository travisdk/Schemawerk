// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, LayoutResult, Rect } from '@schemawerk/core';
import type { ConnectTarget } from './connect-target';
import type { EditingState } from './store';
import type { FlowNode } from './flow-elements';

export function editingFor(id: string, editing: EditingState | null) {
  if (editing?.nodeId !== id) return null;
  return {
    ...(editing.initialText !== undefined ? { initialText: editing.initialText } : {}),
    ...(editing.focus !== undefined ? { focus: editing.focus } : {}),
  };
}

/** React Flows noder for layoutet: én pr. node, med redigering, slip-mål og forbindelsespunkt. */
export function buildNodes(
  layout: LayoutResult,
  doc: DiagramDocument,
  editing: EditingState | null,
  dropTarget: string | null,
  canDrag: (id: string) => boolean,
  connectable: boolean,
  connectTarget: ConnectTarget | null,
  related: readonly string[] = [],
): FlowNode[] {
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));
  const result: FlowNode[] = [];
  for (const item of layout.nodes.values()) {
    const node = nodesById.get(item.id) ?? item.virtual;
    if (!node) continue;
    const isEditing = editing?.nodeId === item.id;
    const nodeConnectable = connectable && item.connectable !== false;
    result.push({
      id: item.id,
      type: 'diagram',
      position: { x: item.x, y: item.y },
      width: item.width,
      height: item.height,
      draggable: !isEditing && canDrag(item.id),
      selectable: false,
      connectable: nodeConnectable,
      zIndex: isEditing ? 10 : item.zIndex,
      ...(item.passThrough ? { className: 'dmx-pass-through' } : {}),
      data: {
        node,
        layout: item,
        editing: editingFor(item.id, editing),
        dropTarget: dropTarget === item.id,
        connectable: nodeConnectable,
        related: related.includes(item.id),
        connectTarget: connectTarget?.nodeId === item.id ? connectTarget.side : null,
      },
    });
  }
  return result;
}

/** Klientkoordinater fra en mus- eller touch-hændelse. */
export function clientPoint(event: MouseEvent | TouchEvent): { clientX: number; clientY: number } {
  if ('changedTouches' in event) {
    const touch = event.changedTouches[0] ?? event.touches[0];
    return { clientX: touch?.clientX ?? 0, clientY: touch?.clientY ?? 0 };
  }
  return event;
}

export function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

/** De to ender af den markerede relation som «a|b» (en streng, så abonnenten kun tegner ved ændring). */
export function relatedEnds(state: {
  readonly doc: DiagramDocument;
  readonly selection: string | null;
}): string {
  const edge = state.selection ? state.doc.edges.find((e) => e.id === state.selection) : undefined;
  return edge ? `${edge.source}|${edge.target}` : '';
}
